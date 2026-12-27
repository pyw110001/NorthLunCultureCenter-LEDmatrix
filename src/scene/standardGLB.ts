import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { asset } from '../asset'

type Compressed = {
  buffer: number
  byteOffset?: number
  byteLength: number
  count: number
  byteStride: number
  mode: string
  filter?: string
}
type BufferView = {
  buffer: number
  byteLength: number
  byteStride?: number
  byteOffset?: number
  extensions?: { EXT_meshopt_compression?: Compressed }
}
type Accessor = {
  bufferView: number
  type: string
  componentType: number
  normalized?: boolean
  byteOffset?: number
  count: number
  min?: number[]
  max?: number[]
}

const align4 = (n: number) => Math.ceil(n / 4) * 4
const signed = (n: number) => Math.max(-1, n / 32767)

/**
 * Build a portable GLB on demand without bundling a second copy of the model.
 * This targets our own fixed glTF-Transform export, with separate signed
 * VEC3 attribute streams. Keep the embedded image, units, node transforms,
 * camera metadata, indices and UV streams intact.
 */
export async function standardGLB() {
  const result = await fetch(asset('models/beilun.glb'))
  if (!result.ok) throw new Error('无法读取模型')
  const file = await result.arrayBuffer()
  const header = new DataView(file)
  const jsonSize = header.getUint32(12, true)
  const binOffset = jsonSize + 28
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, jsonSize))) as {
    accessors: Accessor[]
    buffers: { byteLength: number }[]
    bufferViews: BufferView[]
    extensionsUsed: string[]
    extensionsRequired?: string[]
  }
  await MeshoptDecoder.ready
  const vectors = new Map(
    doc.accessors.filter((a) => a.componentType === 5122).map((a) => [a.bufferView, a]),
  )
  const body: BlobPart[] = []
  let byteLength = 0
  for (const [i, view] of doc.bufferViews.entries()) {
    const compressed = view.extensions?.EXT_meshopt_compression
    let bytes: Uint8Array<ArrayBuffer>
    if (compressed) {
      const { count, byteStride, mode, filter } = compressed
      if (compressed.buffer !== 0 || count * byteStride !== view.byteLength)
        throw Error('Unexpected Meshopt layout')
      bytes = new Uint8Array(view.byteLength)
      const src = new Uint8Array(file, binOffset + (compressed.byteOffset ?? 0), compressed.byteLength)
      MeshoptDecoder.decodeGltfBuffer(bytes, count, byteStride, src, mode, filter)
      delete view.extensions
    } else {
      if (view.buffer !== 0) throw Error('Missing source for buffer view')
      bytes = new Uint8Array(file, binOffset + (view.byteOffset ?? 0), view.byteLength)
    }
    // KHR_mesh_quantization is optional in third-party tools. Use glTF core
    // float positions and normals. Normalized uint16 UVs are already core glTF.
    const a = vectors.get(i)
    if (a) {
      if (
        a.type !== 'VEC3' ||
        !a.normalized ||
        a.byteOffset ||
        view.byteStride !== 8 ||
        a.count * 8 !== bytes.length
      )
        throw Error('Unexpected packed attribute layout')
      const source = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2)
      const dest = new Float32Array(a.count * 3)
      for (let v = 0; v < a.count; v++) {
        for (let c = 0; c < 3; c++) dest[v * 3 + c] = signed(source[v * 4 + c])
      }
      a.componentType = 5126
      delete a.normalized
      if (a.min) a.min = a.min.map(signed)
      if (a.max) a.max = a.max.map(signed)
      view.byteStride = 12
      bytes = new Uint8Array(dest.buffer)
    }
    view.buffer = 0
    view.byteOffset = byteLength
    view.byteLength = bytes.byteLength
    body.push(bytes)
    if (bytes.byteLength % 4) body.push(new Uint8Array(align4(bytes.byteLength) - bytes.byteLength))
    byteLength += align4(bytes.byteLength)
  }
  const keep = (e: string) => e !== 'EXT_meshopt_compression' && e !== 'KHR_mesh_quantization'
  doc.extensionsUsed = doc.extensionsUsed.filter(keep)
  if (doc.extensionsRequired) {
    doc.extensionsRequired = doc.extensionsRequired.filter(keep)
    if (!doc.extensionsRequired.length) delete doc.extensionsRequired
  }
  doc.buffers = [{ byteLength }]
  const encoded = new TextEncoder().encode(JSON.stringify(doc))
  const json = new Uint8Array(align4(encoded.length)).fill(32)
  json.set(encoded)
  const prefix = new Uint32Array([0x46546c67, 2, 28 + json.length + byteLength, json.length, 0x4e4f534a])
  return new Blob([prefix, json, new Uint32Array([byteLength, 0x004e4942]), ...body], {
    type: 'model/gltf-binary',
  })
}
