import {
  Box3,
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Vector2,
  Vector3,
  Scene,
} from 'three'
import { cameras } from './cameras'

export type Settings = {
  scale: number
  x: number
  y: number
  brightness: number
  glow: number
  wrap: boolean
  lights: boolean
  fit: 'stretch' | 'cover' | 'contain'
}
export const defaults: Settings = {
  scale: 100,
  x: 0,
  y: 0,
  brightness: 115,
  glow: 40,
  wrap: true,
  lights: true,
  fit: 'stretch',
}

type Rod = { u: number; bottom: Vector3; top: Vector3; v0: number; v1: number }

// Do not use the tiny luminous quads as pointer hit targets. Connect consecutive
// strip centres on the same row only. No fictitious faces across the open terrace.
function curtain(mesh: Mesh) {
  mesh.updateWorldMatrix(true, false)
  const g = mesh.geometry
  const points = g.getAttribute('position'),
    uv = g.getAttribute('uv')
  const rows = new Map<number, { p: Vector3; v: number }[]>()
  for (let i = 0; i < points.count; i++) {
    const u = uv.getX(i)
    const bucket = rows.get(u) ?? []
    bucket.push({
      p: new Vector3().fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld),
      v: uv.getY(i),
    })
    rows.set(u, bucket)
  }
  const rods: Rod[] = Array.from(rows, ([u, pts]) => {
    const [a, b, c, d] = pts.sort((a, b) => a.p.y - b.p.y)
    return { u, bottom: a.p.lerp(b.p, 0.5), top: c.p.lerp(d.p, 0.5), v0: a.v, v1: d.v }
  }).sort((a, b) => a.u - b.u)
  if (rods.length !== mesh.userData.strips) throw Error('灯带 UV 不完整')
  const pos: number[] = [],
    coords: number[] = [],
    indices: number[] = []
  for (let i = 0; i < rods.length; i++) {
    const a = rods[i],
      b = rods[(i + 1) % rods.length]
    if (i === rods.length - 1 && !mesh.userData.closedLoop) continue
    const start = pos.length / 3,
      u = b.u < a.u ? b.u + 1 : b.u
    pos.push(...a.bottom.toArray(), ...b.bottom.toArray(), ...b.top.toArray(), ...a.top.toArray())
    coords.push(a.u, a.v0, u, b.v0, u, b.v1, a.u, a.v1)
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(coords, 2))
  geometry.setIndex(indices)
  return new Mesh(geometry, new MeshBasicMaterial())
}

export function imageScale(settings: Settings, aspect: number, gate: number) {
  const q = aspect / gate
  const sx = settings.fit === 'cover' ? Math.max(q, 1) : settings.fit === 'contain' ? Math.min(q, 1) : 1
  const sy =
    settings.fit === 'cover' ? Math.max(1 / q, 1) : settings.fit === 'contain' ? Math.min(1 / q, 1) : 1
  return new Vector2(sx * settings.scale * 0.01, sy * settings.scale * 0.01)
}

export class Projection {
  readonly projector = new PerspectiveCamera(40, 1, 90, 650)
  readonly matte = new Scene()
  readonly matrix = new Matrix4()
  readonly aspect: number
  private ray = new Raycaster()
  private occlusion = new Raycaster()
  constructor(led: Mesh[]) {
    const c = this.projector
    c.position.fromArray(cameras.street.position)
    c.lookAt(new Vector3().fromArray(cameras.street.focus))
    c.updateMatrixWorld()
    const box = new Box3()
    for (const strip of led) {
      const surface = curtain(strip)
      this.matte.add(surface)
      const pos = surface.geometry.getAttribute('position')
      for (let i = 0; i < pos.count; i++)
        box.expandByPoint(new Vector3().fromBufferAttribute(pos, i).project(c))
    }
    const mid = box.getCenter(new Vector3()),
      size = box.getSize(new Vector3())
    this.aspect = size.x / size.y
    const crop = new Matrix4()
      .makeScale(1.98 / size.x, 1.98 / size.y, 1)
      .multiply(new Matrix4().makeTranslation(-mid.x, -mid.y, 0))
    c.projectionMatrix.premultiply(crop)
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    this.matrix.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
  }
  /**
   * Source-space artwork guide. Join neighboring centres, including the UV seam
   * only on closed loops. The union follows the CAD elevation and both forks.
   * It is a design envelope, not controller addresses or a second light mesh.
   */
  coverage(target: HTMLCanvasElement, map: Settings, scale: Vector2, overlay: boolean) {
    const ctx = target.getContext('2d')!
    const { width: w, height: h } = target
    const path = new Path2D()
    const point = new Vector3()
    const repeat = map.wrap && map.fit !== 'contain'
    for (const sheet of this.matte.children) {
      if (!(sheet instanceof Mesh)) continue
      const g = sheet.geometry as BufferGeometry
      const pos = g.getAttribute('position'),
        uv = g.getAttribute('uv')
      for (let i = 0; i < pos.count; i += 4) {
        const screen: Vector2[] = []
        for (let k = i; k < i + 4; k++) {
          if (!map.wrap) point.fromBufferAttribute(pos, k).applyMatrix4(this.matrix)
          const x = map.wrap ? uv.getX(k) : 0.5 + 0.5 * point.x
          const y = map.wrap ? uv.getY(k) : 0.5 - 0.5 * point.y
          screen.push(
            new Vector2((x - 0.5 - map.x / 100) / scale.x + 0.5, (y - 0.5 + map.y / 100) / scale.y + 0.5),
          )
        }
        const [a, b, c, d] = screen
        if (!map.wrap && (b.x - a.x) * (d.y - a.y) - (d.x - a.x) * (b.y - a.y) >= 0) continue
        const first = repeat ? Math.floor(a.x) : 0
        const end = repeat ? Math.floor(b.x) : 0
        for (let tile = first; tile <= end; tile++) {
          path.moveTo((a.x - tile) * w, a.y * h)
          for (const v of [b, c, d]) path.lineTo((v.x - tile) * w, v.y * h)
          path.closePath()
        }
      }
    }
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = '#fff'
    ctx.fill(path)
    if (!overlay) return
    const mask = document.createElement('canvas')
    mask.width = w
    mask.height = h
    mask.getContext('2d')!.drawImage(target, 0, 0)
    ctx.save()
    // Keep only a thin contour on the inside, leaving the media untouched.
    ctx.globalCompositeOperation = 'source-in'
    ctx.fillStyle = '#83ffec'
    ctx.fillRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'destination-over'
    ctx.fillStyle = 'rgba(1,4,10,.76)'
    ctx.fillRect(0, 0, w, h)
    const r = Math.max(1, Math.round(w / 860))
    const inner = mask.getContext('2d')!
    inner.globalCompositeOperation = 'destination-in'
    for (const [dx, dy] of [
      [r, 0],
      [-r, 0],
      [0, r],
      [0, -r],
    ]) {
      inner.save()
      inner.translate(dx, dy)
      inner.fill(path)
      inner.restore()
    }
    ctx.globalCompositeOperation = 'destination-out'
    ctx.drawImage(mask, 0, 0)
    ctx.restore()
  }
  point(pixel: Vector2, cam: PerspectiveCamera, map: Settings, scale: Vector2) {
    this.ray.setFromCamera(pixel, cam)
    const hit = this.ray.intersectObjects(this.matte.children, false)[0]
    if (!hit?.uv) return null
    let x = hit.uv.x,
      y = hit.uv.y
    if (!map.wrap) {
      const v = hit.point.clone().sub(this.projector.position)
      if ((hit.face?.normal.dot(v) ?? 1) >= 0) return null
      this.occlusion.far = v.length() - 0.55
      this.occlusion.set(this.projector.position, v.normalize())
      if (this.occlusion.intersectObjects(this.matte.children, false).length) return null
      const p = hit.point.clone().applyMatrix4(this.matrix)
      x = 0.5 + 0.5 * p.x
      y = 0.5 - 0.5 * p.y
    }
    x = (x - 0.5 - map.x * 0.01) / scale.x + 0.5
    y = (y - 0.5 + map.y * 0.01) / scale.y + 0.5
    if (map.wrap && map.fit !== 'contain') x -= Math.floor(x)
    return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { u: x, v: y } : null
  }
  dispose() {
    this.matte.traverse((o) => {
      if (o instanceof Mesh) {
        o.geometry.dispose()
        o.material.dispose()
      }
    })
  }
}
