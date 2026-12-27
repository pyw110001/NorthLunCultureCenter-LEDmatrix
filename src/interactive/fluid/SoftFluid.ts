import { generateFluidPaletteLUT, type FluidCustomColors, type FluidPaletteType } from './fluidPalettes'

type Options = {
  particleCount: number
  particleRadius: number
  gravity: number
  viscosityStrength: number
  palette: FluidPaletteType
  customColors: FluidCustomColors
}

/** Canvas fallback for machines without WebGPU. A low-resolution velocity field
 * exchanges momentum between nearby particles in two passes. No pairwise search. */
export class SoftFluid {
  readonly canvas = document.createElement('canvas')
  private ctx: CanvasRenderingContext2D
  private frame = 0
  private previous = 0
  private state = new Float32Array(0)
  private grid = new Float32Array(97 * 49 * 3)
  private pointer = { x: 0, y: 0, f: 0 }
  private colors: string[] = []
  constructor(
    private width: number,
    private height: number,
    private config: Options,
  ) {
    this.canvas.width = width
    this.canvas.height = height
    this.ctx = this.canvas.getContext('2d', { alpha: false })!
    this.updateConfig(config)
  }
  updateConfig(next: Options) {
    this.config = next
    const c = generateFluidPaletteLUT(next.palette, next.customColors)
    this.colors = Array.from({ length: 32 }, (_, i) => {
      const j = Math.round((i * 255) / 31) * 4
      return 'rgb(' + [c[j], c[j + 1], c[j + 2]].map((t) => Math.floor(t * 255)).join(',') + ')'
    })
    if (this.state.length !== next.particleCount * 4) this.resetSimulation()
    else this.draw(0)
  }
  resetSimulation() {
    this.state = new Float32Array(this.config.particleCount * 4)
    let seed = 37
    const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
    for (let i = 0; i < this.state.length; i += 4) {
      const u = random()
      this.state[i] = u * this.width
      this.state[i + 1] = this.height * (0.19 + random() * 0.53 + Math.sin(u * Math.PI * 4) * 0.16)
      this.state[i + 2] = random() * 125 - 62
    }
    this.ctx.clearRect(0, 0, this.width, this.height)
    this.draw(0)
  }
  setNormalizedPointer(u: number, v: number, f: number) {
    this.pointer = { x: u * this.width, y: v * this.height, f }
  }
  private draw(dt: number) {
    const { width: w, height: h, ctx: g, config, grid: q, state: p, pointer: mouse } = this
    const ix = (x: number, y: number) =>
      3 *
      (Math.min(96, Math.max(0, Math.floor((96 * x) / w))) +
        97 * Math.min(48, Math.max(0, Math.floor((48 * y) / h))))
    q.fill(0)
    for (let i = 0; i < p.length; i += 4) {
      const j = ix(p[i], p[i + 1])
      q[j]++
      q[j + 1] += p[i + 2]
      q[j + 2] += p[i + 3]
    }
    g.globalCompositeOperation = 'source-over'
    g.fillStyle = dt ? 'rgba(2,5,12,.32)' : '#02050c'
    g.fillRect(0, 0, w, h)
    const r = (config.particleRadius * w) / 1440
    g.globalCompositeOperation = 'lighter'
    g.globalAlpha = 0.76
    for (let i = 0; i < p.length; i += 4) {
      let x = p[i],
        y = p[i + 1],
        vx = p[i + 2],
        vy = p[i + 3]
      const cell = ix(x, y),
        blend = Math.min(0.9, dt * config.viscosityStrength * 8)
      vx += (q[cell + 1] / q[cell] - vx) * blend
      vy += (q[cell + 2] / q[cell] - vy) * blend
      const dx = mouse.x - x,
        dy = mouse.y - y
      const force = mouse.f * Math.exp(-(dx * dx + dy * dy) / (0.049 * w * w)) * 29
      const pressure = 0.5 * Math.min(30, Math.max(1, q[cell] - 1)) * (w / 1440)
      vx +=
        (dx * force +
          Math.sin(y * 0.017 + this.previous * 0.0009) * 80 +
          pressure * (((cell / 3) % 97) + 0.5 - (x * 96) / w) * 500) *
        dt
      vy +=
        (dy * force -
          config.gravity * 18 +
          pressure * (Math.floor(cell / 291) + 0.5 - (y * 48) / h) * 500) *
        dt
      x += vx * dt
      y += vy * dt
      if (x < r || x > w - r) vx *= -0.75
      if (y < r || y > h - r) vy *= -0.8
      p[i] = Math.max(r, Math.min(w - r, x))
      p[i + 1] = Math.max(r, Math.min(h - r, y))
      p[i + 2] = vx * Math.exp(-dt * 0.8)
      p[i + 3] = vy * Math.exp(-dt * 0.8)
      g.fillStyle = this.colors[Math.min(31, Math.floor(Math.hypot(vx, vy) * 0.066))]
      g.beginPath()
      g.arc(p[i], p[i + 1], r, 0, Math.PI * 2)
      g.fill()
    }
    g.globalAlpha = 1
    g.globalCompositeOperation = 'source-over'
  }
  private tick = (now: number) => {
    if (now - this.previous >= 16) {
      this.draw(Math.min(0.032, (now - this.previous) * 0.001))
      this.previous = now
    }
    this.frame = requestAnimationFrame(this.tick)
  }
  start() {
    if (!this.frame) {
      this.previous = performance.now()
      this.frame = requestAnimationFrame(this.tick)
    }
  }
  stop() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
  }
  pause() {
    this.stop()
  }
  resume() {
    this.start()
  }
  destroy() {
    this.stop()
    this.canvas.width = 1
    this.canvas.height = 1
  }
}
