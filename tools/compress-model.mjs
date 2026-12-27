// Preserve the CAD fins and all mapping faces. Reduce the small-scale details
// only on dense non-mapping meshes. Each mesh has a separate quantization grid.
import { NodeIO, Logger } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, prune, simplifyPrimitive, weld } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer'
import { mkdir, stat, rename } from 'node:fs/promises'
import { resolve } from 'node:path'
import { checkModel } from './model-contract.mjs'

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
  'meshopt.decoder': MeshoptDecoder,
})
const doc = await io.read(resolve('.cache/beilun-raw.glb'))
doc.setLogger(new Logger(Logger.Verbosity.WARN))
await doc.transform(weld())
const targets = {
  Crown: 0.19,
  Bench: 0.26,
  Brass: 0.5,
  Steps: 0.36,
  Frames: 0.55,
  Auditorium: 0.25,
  Partitions: 0.3,
  Dark: 0.53,
  Parapet: 0.5,
  Perforated: 0.6,
  Bronze: 0.7,
}
for (const mesh of doc.getRoot().listMeshes()) {
  const ratio = targets[mesh.getName()]
  if (!ratio) continue
  for (const prim of mesh.listPrimitives()) {
    simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio, error: 0.00012, lockBorder: false })
  }
}
await doc.transform(
  prune({ keepAttributes: true }),
  meshopt({
    encoder: MeshoptEncoder,
    level: 'medium',
    quantizationVolume: 'mesh',
    quantizePosition: 16,
    quantizeNormal: 10,
    quantizeTexcoord: 16,
  }),
)
await mkdir('public/models', { recursive: true })
const tmp = resolve('.cache/beilun-compact.glb')
await io.write(tmp, doc)
await checkModel(tmp)
console.log('Beilun web GLB', ((await stat(tmp)).size / 1e6).toFixed(2) + ' MB')
await rename(tmp, resolve('public/models/beilun.glb'))
