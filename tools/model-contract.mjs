import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'

export async function checkModel(path = 'public/models/beilun.glb') {
  await MeshoptDecoder.ready
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const root = (await io.read(path)).getRoot()
  const csv = (await readFile('blender/fins.csv', 'utf8'))
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((r) => r.split(','))
  assert.equal(new Set(csv.map((r) => r[3])).size, 1749, 'one GUID per mapped fin')
  const totalHeight = Math.max(...csv.map((row) => +row[7])) - 12
  assert.equal(new Set(csv.map((row) => row[2])).size, 1749)
  const groups = { Crown: 608, Terrace: 371, Base: 770 }
  for (const [group, count] of Object.entries(groups)) {
    const r = csv.filter((row) => row[0] === group)
    assert.equal(r.length, count, group + ' count')
    for (let j = 0; j < count; j++) {
      assert.equal(Number(r[j][1]), j + 1)
      if (j === 0 && group === 'Terrace') continue
      const a = r[j],
        b = r[(j + count - 1) % count]
      const pitch = Math.hypot(a[4] - b[4], a[5] - b[5])
      assert.ok(pitch > 0.46 && pitch < 0.62, 'unexpected pitch or discontinuity on ' + group)
      const du = (1 + Number(a[11]) - Number(b[11])) % 1
      assert.ok(du > 0.0006 && du < 0.0026, 'UV seam or reversed U on ' + group)
    }
  }
  const nodes = root.listNodes().filter((n) => n.getMesh())
  const mapped = nodes.filter((n) => n.getExtras().videoSurface)
  assert.equal(mapped.length, 3)
  let triangles = 0,
    checked = 0,
    maxError = 0
  for (const n of nodes) {
    const name = n.getName()
    assert.equal(name, n.getExtras().role)
    const mesh = n.getMesh()
    for (const p of mesh.listPrimitives()) {
      triangles += p.getIndices().getCount() / 3
      if (!n.getExtras().videoSurface) continue
      const group = name.slice(4)
      assert.ok(group in groups && n.getExtras().closedLoop === (group !== 'Terrace'))
      const fins = csv.filter((r) => r[0] === group)
      assert.equal(n.getExtras().strips, fins.length)
      assert.equal(p.getIndices().getCount(), 6 * fins.length)
      const pos = p.getAttribute('POSITION'),
        uv = p.getAttribute('TEXCOORD_0'),
        side = p.getAttribute('TEXCOORD_1')
      assert.ok(uv && side, name + ' is missing LED_Unwrap or LED_Optics')
      const m = n.getWorldMatrix(),
        rows = new Map(),
        vertices = []
      for (let i = 0; i < pos.getCount(); i++) {
        const [x, y, z] = pos.getElement(i, []),
          [u, v] = uv.getElement(i, []),
          [edge, depth] = side.getElement(i, [])
        const xyz = [0, 1, 2].map((j) => m[j] * x + m[4 + j] * y + m[8 + j] * z + m[12 + j])
        assert.ok([u, v, edge].every((v) => v >= 0 && v <= 1))
        if (!rows.has(u)) rows.set(u, [])
        rows.get(u).push([...xyz, v, edge, depth])
        vertices.push({ xyz, u })
      }
      const trianglesByColumn = new Map(),
        indices = p.getIndices().getArray()
      for (let j = 0; j < indices.length; j += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => vertices[indices[j + k]])
        assert.ok(a.u === b.u && a.u === c.u, 'joined adjacent light strips')
        const [ux, uy, uz] = b.xyz.map((v, k) => v - a.xyz[k])
        const [vx, vy, vz] = c.xyz.map((v, k) => v - a.xyz[k])
        const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
        const length = Math.hypot(...normal)
        assert.ok(length > 0)
        if (!trianglesByColumn.has(a.u)) trianglesByColumn.set(a.u, [])
        trianglesByColumn.get(a.u).push(normal.map((v) => v / length))
      }
      const sorted = [...rows.entries()].sort(([a], [b]) => a - b)
      assert.equal(sorted.length, fins.length)
      fins.sort((a, b) => Number(a[11]) - Number(b[11]))
      for (let i = 0; i < sorted.length; i++) {
        const [u, quad] = sorted[i]
        const row = fins[i]
        const [x, y, z0, z1, nx, ny, width, expectedU] = row.slice(4).map(Number)
        assert.equal(quad.length, 4)
        const normals = trianglesByColumn.get(u)
        assert.equal(normals?.length, 2)
        assert.ok(
          normals.every((n) => n[0] * nx - n[2] * ny > 0.995),
          'inverted diffuser on ' + row[3],
        )
        for (const p of quad) {
          assert.ok(Math.abs(p[5] - (1 - width)) < 0.00003, 'UV1 spread decoding')
          assert.ok(
            Math.abs(p[3] - (1 - (p[1] - 12) / totalHeight)) < 0.00015,
            'vertical UV does not match elevation',
          )
        }
        assert.ok(Math.abs(expectedU - u) < 0.00002)
        assert.ok(width >= 0.098 && width <= 0.202)
        const centre = (j) => quad.reduce((sum, p) => sum + p[j], 0) / 4
        const err = Math.hypot(centre(0) - (x + 98.692 + 0.018 * nx), centre(2) + (y - 104 + 0.018 * ny))
        maxError = Math.max(err, maxError)
        assert.ok(err < 0.004, name + ' centre error ' + err)
        const [a, b, c, d] = quad.sort((a, b) => a[1] - b[1])
        assert.ok(Math.abs(a[1] - z0 - 0.045) < 0.004 && Math.abs(d[1] - z1 + 0.075) < 0.004)
        assert.ok(a[3] > c[3] && b[3] > d[3] && Math.abs(a[4] - b[4]) > 0.98)
        checked++
      }
    }
  }
  assert.equal(checked, 1749)
  assert.ok(
    nodes.some((n) => n.getName() === 'OuterFins') && nodes.some((n) => n.getName() === 'CrownGlass'),
  )
  assert.ok(root.listCameras().length >= 3)
  console.log({ meshes: nodes.length, triangles, groups, checked, maxCentreErrorMetres: maxError })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await checkModel(process.argv[2])
