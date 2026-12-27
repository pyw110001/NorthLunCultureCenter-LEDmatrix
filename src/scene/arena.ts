import {
  CanvasTexture,
  LinearFilter,
  Matrix4,
  Mesh,
  NoColorSpace,
  Scene,
  ShaderMaterial,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  VideoTexture,
  WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import vertexShader from './led.vert.glsl?raw'
import fragmentShader from './led.frag.glsl?raw'
import { asset } from '../asset'
import { Projection, defaults, imageScale, type Settings } from './projection'
import { Rig, type View } from './cameras'
import { Composite, depthTarget } from './composite'
import { building } from './architecture'
export { defaults, type Settings } from './projection'
export type Quality = '低' | '中' | '高'
type Media = HTMLVideoElement | HTMLCanvasElement

export class Arena {
  private renderer: WebGLRenderer
  private base = new Scene()
  private lights = new Scene()
  private rig: Rig
  private composite = new Composite()
  private depth = depthTarget(3072, 1024)
  private projection?: Projection
  private finish?: ReturnType<typeof building>
  private source?: Media
  private guide?: HTMLCanvasElement
  private guideKey = ''
  private texture?: Texture
  private frame = -1
  private id = 0
  private disposed = false
  private lost = false
  private observer: ResizeObserver
  private sceneDirty = true
  private lightDirty = true
  private visible = true
  private quality: Quality = '高'
  private map = { ...defaults }
  private uniforms = {
    projector: { value: new Matrix4() },
    eye: { value: new Vector3() },
    baseDepth: { value: this.composite.base.depthTexture },
    projectorDepth: { value: this.depth.depthTexture },
    signalMap: { value: null as Texture | null },
    pixel: { value: 0 },
    viewport: { value: new Vector2() },
    offset: { value: new Vector2() },
    clipping: { value: new Vector2() },
    mediaScale: { value: new Vector2(1, 1) },
    power: { value: 1.15 },
    wrapMode: { value: true },
    tileU: { value: true },
  }
  private led = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    defines: { USE_UV1: 1 },
    uniforms: this.uniforms,
  })
  constructor(
    readonly canvas: HTMLCanvasElement,
    drag: () => void,
    private message: (s: string) => void,
  ) {
    this.renderer = new WebGLRenderer({
      canvas,
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    })
    this.renderer.setClearColor(0, 0)
    this.rig = new Rig(
      canvas,
      () => {
        this.sceneDirty = true
      },
      drag,
    )
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(canvas)
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestore)
    this.resize()
  }
  private onLost = (e: Event) => {
    e.preventDefault()
    this.lost = true
    this.message('图形上下文已丢失，正在等待恢复')
  }
  private onRestore = () => {
    this.lost = false
    this.sceneDirty = true
    this.renderMatte()
    this.message('')
  }
  async init() {
    const tex = new TextureLoader()
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const [model, sky, data, context] = await Promise.all([
      loader.loadAsync(asset('models/beilun.glb')),
      tex.loadAsync(asset('models/dusk.webp')),
      tex.loadAsync(asset('models/light-data.png')),
      tex.loadAsync(asset('models/context-data.png')),
    ])
    if (this.disposed) {
      sky.dispose()
      data.dispose()
      context.dispose()
      return
    }
    const finish = (this.finish = building(sky, data, context))
    const objects: Mesh[] = []
    model.scene.updateMatrixWorld(true)
    model.scene.traverse((o) => {
      if (o instanceof Mesh) objects.push(o)
    })
    const mapped: Mesh[] = []
    for (const mesh of objects) {
      mesh.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale)
      if (mesh.userData.videoSurface) {
        if (!Array.isArray(mesh.material)) mesh.material.dispose()
        mesh.material = this.led
        this.lights.add(mesh)
        mapped.push(mesh)
      } else {
        finish.finish(mesh)
        this.base.add(mesh)
      }
    }
    if (mapped.length !== 3) throw Error('模型需要三个 LED 分区')
    this.base.add(finish.sky)
    if (finish.glare) this.base.add(finish.glare)
    this.projection = new Projection(mapped)
    this.uniforms.projector.value.copy(this.projection.matrix)
    this.uniforms.eye.value.copy(this.projection.projector.position)
    this.renderMatte()
    this.resize()
    this.draw()
    this.canvas.dataset.ready = 'true'
    this.id = requestAnimationFrame(this.loop)
  }
  private renderMatte() {
    if (!this.projection) return
    // The continuous occluder is only used by the fixed projector. It must
    // never show in the viewing camera or light up a gap between physical ribs.
    const r = this.renderer
    r.setRenderTarget(this.depth)
    r.render(this.projection.matte, this.projection.projector)
    r.setRenderTarget(null)
  }
  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas
    if (!w || !h || this.disposed || this.lost) return
    const quality = this.quality
    const dpr = Math.min(
      quality === '高' ? Math.max(1.25, devicePixelRatio) : quality === '中' ? 1 : 0.72,
      Math.sqrt((quality === '高' ? 4600000 : 2400000) / (w * h)),
      2,
    )
    this.renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false)
    const { width, height } = this.canvas
    this.rig.resize(w / h)
    this.composite.resize(
      width,
      height,
      quality === '低' ? 0 : Math.min(4, this.renderer.capabilities.maxSamples),
    )
    this.uniforms.viewport.value.set(width, height)
    this.sceneDirty = true
  }
  environment(options: { night: boolean; trees: boolean; blocks: boolean }) {
    this.finish?.environment(options)
    this.sceneDirty = true
  }
  setQuality(q: Quality) {
    if (this.quality !== q) {
      this.quality = q
      this.resize()
    }
  }
  setInteraction(interact: boolean) {
    this.rig.interaction(interact)
  }
  show(visible: boolean) {
    this.visible = visible
    if (visible) this.resize()
  }
  setView(key: View) {
    this.rig.setView(key)
    this.sceneDirty = true
  }
  restore() {
    this.sceneDirty = true
    return this.rig.restore()
  }
  spin(value: boolean) {
    this.rig.spin(value)
  }
  settings(value: Settings) {
    this.map = value
    this.uniforms.wrapMode.value = value.wrap
    this.uniforms.tileU.value = value.wrap && value.fit !== 'contain'
    this.uniforms.offset.value.set(value.x / 100, -value.y / 100)
    this.uniforms.power.value = value.brightness / 100
    this.lightDirty = true
  }
  setLive(media: Media | null) {
    if (this.disposed) return
    if (this.source !== media || !this.texture) {
      this.texture?.dispose()
      this.source = media ?? undefined
      this.frame = -1
      this.texture =
        media instanceof HTMLVideoElement
          ? new VideoTexture(media)
          : media
            ? new CanvasTexture(media)
            : undefined
      if (this.texture) {
        this.texture.flipY = false
        this.texture.colorSpace = NoColorSpace
        this.texture.minFilter = this.texture.magFilter = LinearFilter
        this.texture.generateMipmaps = false
        this.texture.needsUpdate = true
      }
      this.uniforms.signalMap.value = this.texture ?? null
    } else if (media instanceof HTMLCanvasElement || media?.paused) {
      this.texture.needsUpdate = true
    } else {
      // A video already has a VideoTexture frame callback. Sampling the same
      // frame from the preview mixer must not enqueue another composite pass.
      return
    }
    this.lightDirty = true
  }
  private mediaScale() {
    const m = this.source
    const aspect =
      m instanceof HTMLVideoElement
        ? m.videoWidth / m.videoHeight
        : m instanceof HTMLCanvasElement
          ? m.width / m.height
          : 2
    const gate = this.map.wrap ? 2038 / 800 : (this.projection?.aspect ?? 3.56)
    return imageScale(this.map, aspect || 2, gate)
  }
  setGuide(c?: HTMLCanvasElement) {
    this.guide = c
    this.guideKey = ''
    if (c) this.paintGuide(c, true)
  }
  private paintGuide(c: HTMLCanvasElement, overlay: boolean) {
    const m = this.source
    if (!m || !this.projection) return false
    const [w, h] = m instanceof HTMLVideoElement ? [m.videoWidth, m.videoHeight] : [m.width, m.height]
    if (!w || !h) return false
    const { wrap, scale, x, y, fit } = this.map
    const key = [w, h, wrap, scale, x, y, fit].join('/')
    if (overlay && key === this.guideKey) return true
    if (overlay) this.guideKey = key
    const factor = Math.min(1, 4096 / Math.max(w, h))
    c.width = Math.max(1, Math.round(w * factor))
    c.height = Math.max(1, Math.round(h * factor))
    this.projection.coverage(c, this.map, this.mediaScale(), overlay)
    return true
  }
  guidePNG() {
    const c = document.createElement('canvas')
    if (!this.paintGuide(c, false)) return null
    return new Promise<Blob>((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('模板导出失败')))),
    )
  }
  mediaPoint(x: number, y: number) {
    const r = this.canvas.getBoundingClientRect()
    if (!this.projection || !r.width || !r.height) return null
    const pixel = new Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2)
    return this.projection.point(pixel, this.rig.camera, this.map, this.mediaScale())
  }
  private loop = (now: number) => {
    if (this.disposed) return
    this.id = requestAnimationFrame(this.loop)
    if (this.lost || document.hidden || !this.projection) return
    if (!this.visible) {
      if (this.guide) this.paintGuide(this.guide, true)
      return
    }
    if (this.rig.tick(now) === false) return
    if (
      this.source instanceof HTMLVideoElement &&
      this.source.readyState >= 2 &&
      (this.texture?.version !== this.mediaVersion ||
        (typeof this.source.requestVideoFrameCallback !== 'function' &&
          this.frame !== this.source.currentTime))
    )
      this.lightDirty = true
    if (this.sceneDirty || this.lightDirty) this.draw()
  }
  private mediaVersion = -1
  private draw() {
    if (this.disposed || !this.projection || this.lost) return
    const r = this.renderer,
      c = this.rig.camera,
      buffers = this.composite
    if (this.sceneDirty) {
      this.finish!.sky.position.copy(c.position)
      if (this.finish?.glare) this.finish.glare.material.uniforms.screen.value = this.canvas.height
      this.uniforms.pixel.value = (2 * Math.tan((c.fov * Math.PI) / 360)) / this.canvas.height
      this.uniforms.clipping.value.set(c.near, c.far)
      r.setRenderTarget(buffers.base)
      r.render(this.base, c)
      this.sceneDirty = false
    }
    const v = this.source
    const hasFrame = !!v && (!(v instanceof HTMLVideoElement) || v.readyState >= 2)
    const on = hasFrame && this.map.lights && this.map.brightness > 0
    r.setRenderTarget(buffers.light)
    if (on) {
      this.uniforms.mediaScale.value.copy(this.mediaScale())
      if (v instanceof HTMLVideoElement) {
        if (this.frame !== v.currentTime && v.paused && this.texture) this.texture.needsUpdate = true
        this.frame = v.currentTime
      }
      r.render(this.lights, c)
      this.mediaVersion = this.texture?.version ?? -1
    } else {
      r.clear()
      if (v instanceof HTMLVideoElement) this.frame = v.currentTime
      this.mediaVersion = this.texture?.version ?? -1
    }
    buffers.draw(r, on ? this.map.glow / 100 : 0, on)
    this.lightDirty = false
  }
  capture() {
    this.draw()
    return new Promise<Blob>((resolve, reject) =>
      this.canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('截图失败'))), 'image/png'),
    )
  }
  dispose() {
    this.disposed = true
    this.observer.disconnect()
    cancelAnimationFrame(this.id)
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onRestore)
    this.rig.dispose()
    this.texture?.dispose()
    this.finish?.release()
    this.depth.dispose()
    this.projection?.dispose()
    this.composite.dispose()
    for (const s of [this.base, this.lights]) {
      s.traverse((o) => {
        if (o instanceof Mesh) {
          o.geometry.dispose()
          o.material.uniforms?.foliage?.value?.dispose()
          o.material.dispose()
        }
      })
    }
    this.renderer.dispose()
  }
}
