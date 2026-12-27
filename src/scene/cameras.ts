import { Camera, MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

export const cameras = {
  free: { title: '自由视角', position: [-209, 54, 161], focus: [0, 21, 3], fov: 36 },
  street: { title: '街景正面', position: [-197.1, 12, 248.71], focus: [0, 23, 0], fov: 32 },
  aerial: { title: '鸟瞰全景', position: [-226, 171, 143], focus: [0, 16, 3], fov: 43 },
  plaza: { title: '广场人视', position: [-92, 3.2, 132], focus: [0, 20, 13], fov: 74 },
  terrace: { title: '露台近景', position: [-83, 70, 119], focus: [7, 25, 45], fov: 51 },
  east: { title: '东侧立面', position: [207, 34, -19], focus: [0, 18, -4], fov: 57 },
  back: { title: '建筑背面', position: [95, 39, -230], focus: [0, 19, -8], fov: 47 },
  top: { title: '屋顶俯视', position: [-0.1, 291, 1.7], focus: [0, 0, 0], fov: 53 },
} as const
export type View = keyof typeof cameras

export class Rig {
  readonly camera = new PerspectiveCamera(32, 1, 0.5, 3400)
  readonly controls: OrbitControls<Camera>
  private initial: View = 'free'
  private lower = new Vector3(-112, 0, -130)
  private upper = new Vector3(112, 75, 130)
  private fov = 46
  private rotating = false
  private locked = false
  private last = 0
  constructor(canvas: HTMLCanvasElement, invalidate: () => void, onDrag: () => void) {
    const c = new OrbitControls(this.camera, canvas)
    this.controls = c
    c.maxDistance = 690
    c.minDistance = 7
    c.minPolarAngle = 0.005
    c.maxPolarAngle = Math.PI * 0.535
    c.enableDamping = true
    c.dampingFactor = 0.105
    c.autoRotateSpeed = 0.68
    c.rotateSpeed = 0.72
    c.zoomSpeed = 0.85
    c.addEventListener('change', invalidate)
    c.addEventListener('start', onDrag)
    this.restore()
  }
  setView(key: View) {
    const c = this.controls
    const p = cameras[key]
    this.initial = key
    c.autoRotate = false
    c.maxPolarAngle = Math.PI * 0.535
    this.rotating = false
    // Drain the old orbit velocity before applying a saved camera.
    c.enableDamping = false
    c.update()
    c.target.fromArray(p.focus)
    this.camera.position.fromArray(p.position)
    this.fov = p.fov
    this.resize(this.camera.aspect)
    c.update()
    c.enableDamping = true
  }
  restore() {
    this.setView(this.initial)
    return this.initial
  }
  resize(aspect: number) {
    this.camera.aspect = aspect
    // Preserve the horizontal gate in portrait and the building height in wide mode.
    this.camera.fov = Math.min(
      105,
      MathUtils.radToDeg(
        2 * Math.atan(Math.tan(MathUtils.degToRad(this.fov / 2)) / Math.min(1.63, aspect)),
      ),
    )
    this.camera.updateProjectionMatrix()
  }
  interaction(value: boolean) {
    this.locked = value
    this.controls.enabled = !value
    this.controls.autoRotate = this.rotating && !value
  }
  spin(value: boolean) {
    this.rotating = value
    this.controls.autoRotate = value && !this.locked
  }
  tick(now: number) {
    // Capping only the automatic tour avoids needlessly rendering the entire
    // district at 144/240 Hz. Manual input still uses the native refresh.
    if (this.controls.autoRotate && now - this.last < 16) return false
    const dt = MathUtils.clamp((now - this.last) / 1000, 0, 0.05)
    this.last = now
    const c = this.controls
    if (!c.enabled) return
    c.target.clamp(this.lower, this.upper)
    const floorAngle = Math.acos(
      MathUtils.clamp((1.35 - c.target.y) / Math.max(c.getDistance(), 7), -1, 1),
    )
    c.maxPolarAngle = Math.min(Math.PI * 0.535, floorAngle)
    c.update(dt)
    if (this.camera.position.y < 1.349) {
      this.camera.position.y = 1.35
      this.camera.lookAt(c.target)
    }
  }
  dispose() {
    this.controls.dispose()
  }
}
