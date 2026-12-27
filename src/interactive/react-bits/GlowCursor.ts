/* React Bits | David Haz | 6d8aba2 | Studio adaptation, see ../../../public/licenses/react-bits.md */
import type { Point } from '../input'
import { projection } from './fluid'
import { advectFragment, fluidVertex } from './fluidShaders'
import * as shader from './glowShaders'
import type { Cursor } from './settings'
import { type Frame, type Surface, rgb } from './surface'

// Pen sizes are in the same 2:1 coordinate system on desktop, mobile and the venue.
const W = 1200,
  H = 600
const quality = { 低: [96, 384], 中: [128, 576], 高: [160, 768] }
const noDecay = [1, 1, 1, 1]
// Use the same UV footprint at all three quality levels, including on small screens.
const bloomSteps = Array.from({ length: 5 }, (_, i) => {
  const stride = 2 ** (i + 1) / 720
  return [stride / 2, stride]
})

function allocate(gpu: Surface, level: Cursor['quality']) {
  const [sim, resolution] = quality[level]
  const h = Math.min(gpu.height, resolution),
    w = h * 2
  const flow = gpu.pair(sim * 2, sim, 'fluid')
  const pressure = gpu.pair(sim * 2, sim, 'fluid')
  const divergence = gpu.target(sim * 2, sim, 'fluid')
  const dye = gpu.pair(w, h, 'color')
  const forward = gpu.target(w, h),
    back = gpu.target(w, h)
  const bloom = bloomSteps.map((_, i) => gpu.target(w >> (i + 1), h >> (i + 1)))
  const maps = [
    flow.read,
    flow.write,
    pressure.read,
    pressure.write,
    divergence,
    dye.read,
    dye.write,
    forward,
    back,
    ...bloom,
  ]
  return { level, maps, flow, pressure, divergence, dye, forward, back, bloom }
}

function preview(t: number) {
  return { x: 600 + 215 * Math.sin(t * 1.9), y: 328 - 100 * Math.sin(3.8 * t + 0.4) }
}

export function build(gpu: Surface) {
  const splat = gpu.pass(shader.SPLAT)
  const { project, scale: resampleFlow } = projection(gpu, 20)
  const advectFlow = gpu.pass(advectFragment, fluidVertex)
  const advect = gpu.pass(shader.ADVECT)
  const correct = gpu.pass(shader.MACCORMACK)
  const prefilter = gpu.pass(shader.PREFILTER)
  const down = gpu.pass(shader.DOWN)
  const up = gpu.pass(shader.UP, undefined, true)
  const display = gpu.pass(shader.DISPLAY)
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  let maps: ReturnType<typeof allocate>
  let wrapped: boolean | undefined
  let pen: { x: number; y: number; vx: number; vy: number; stroke: number } | null = null
  let clock = 0,
    quiet = 0,
    turn = 0
  let intro = true,
    fresh = true,
    asleep = false
  const taps: Point[] = []
  let rendered: Cursor | undefined

  function prepare(level: Cursor['quality'], wrap: boolean) {
    if (wrap !== wrapped) pen = null
    if (maps?.level !== level) {
      const old = maps
      maps = allocate(gpu, level)
      // Keep a paused drawing intact when changing the simulation resolution.
      if (old) {
        const { flow, dye } = maps
        advect(dye.read, {
          uSource: old.dye.read,
          uVelocity: flow.read,
          uVelocityTexel: flow.read.texel,
          uDt: 0,
          uDecay: noDecay,
        })
        // Velocities are measured in grid cells per second.
        resampleFlow(flow.read, {
          uTexel: old.flow.read.texel,
          uSource: old.flow.read,
          uValue: flow.read.height / old.flow.read.height,
        })
        old.maps.forEach((t) => gpu.free(t))
      }
      wrapped = undefined
    }
    if (wrap !== wrapped) {
      for (const t of maps.maps) gpu.wrap(t, wrap)
      wrapped = wrap
    }
  }

  // Modes 0/1 deposit a burst, 2/3 integrate a swept pen. Odd modes carry velocity.
  function deposit(
    mode: 0 | 1 | 2 | 3,
    x: number,
    y: number,
    x2: number,
    y2: number,
    radius: number,
    value: number[],
    strength = 1,
    wide = radius,
  ) {
    const pair = mode % 2 === 1 ? maps.flow : maps.dye
    splat(pair.write, {
      uTarget: pair.read,
      uAspect: W / H,
      uWrap: Number(wrapped),
      uA: [x / W, 1 - y / H],
      uB: [x2 / W, 1 - y2 / H],
      uRadius: radius / H,
      uWide: wide / H,
      uValue: value,
      uMode: mode,
      uStrength: strength,
    })
    pair.swap()
    quiet = 0
    asleep = false
  }

  function follow(x: number, y: number, stroke: number, radius: number, speed: number, dt: number) {
    if (!pen || pen.stroke !== stroke) {
      pen = { x, y, vx: 0, vy: 0, stroke }
      return
    }
    const { x: px, y: py } = pen
    if (wrapped) x -= W * Math.round((x - px) / W)
    if (reduce || speed >= 1) {
      pen.x = x
      pen.y = y
      pen.vx = pen.vy = 0
    } else {
      // Closed-form critically damped spring, preserving the demo's response at any FPS.
      const omega = 10 + speed * 50,
        decay = Math.exp(-omega * dt)
      const ax = pen.vx + omega * (px - x),
        ay = pen.vy + omega * (py - y)
      pen.x = x + (px - x + ax * dt) * decay
      pen.y = y + (py - y + ay * dt) * decay
      pen.vx = (pen.vx - omega * ax * dt) * decay
      pen.vy = (pen.vy - omega * ay * dt) * decay
    }
    const dx = pen.x - px,
      dy = pen.y - py
    if (Math.hypot(dx, dy) < 0.05) return
    if (!reduce) {
      const scale = maps.flow.read.height / (H * Math.max(dt, 0.001))
      deposit(3, px, py, pen.x, pen.y, radius * 4 + 18, [dx * scale, -dy * scale, 0], 0.45)
    }
    deposit(2, px, py, pen.x, pen.y, radius, [5.6, 5.6, 0.7], 1, radius * 5 + 6)
  }

  function burst({ u, v }: Point, radius: number) {
    const x = u * W,
      y = v * H
    const scale = (760 * maps.flow.read.height) / H
    turn += 2.39996
    for (let i = 0; i < 6; i++) {
      const angle = turn + (i * Math.PI) / 3 + 0.22 * Math.sin(3 * turn + i * 5)
      const reach = 27 + 7 * Math.cos(4 * turn + i * 2.5)
      const c = Math.cos(angle),
        s = Math.sin(angle)
      const ax = x + 3 * c,
        ay = y + 3 * s,
        bx = x + reach * c,
        by = y + reach * s
      if (!reduce)
        deposit(
          1,
          ax,
          ay,
          bx,
          by,
          18,
          [Math.cos(angle + 0.6) * scale, -Math.sin(angle + 0.6) * scale, 0],
          0.9,
        )
      deposit(0, ax, ay, bx, by, radius * 1.1, [2.4, 2.4, 0.3], 1, radius * 5 + 6)
    }
    deposit(0, x, y, x, y, radius * 2.2, [1.8, 1.8, 0.4], 1, radius * 7 + 10)
  }

  function step(dt: number, linger: number) {
    const { flow, pressure, divergence, dye, forward, back } = maps
    if (!reduce) {
      project(flow, pressure, divergence, dt, !!wrapped)
      advectFlow(flow.write, {
        uSource: flow.read,
        uVelocity: flow.read,
        uTexel: flow.read.texel,
        uDt: dt,
        uFade: Math.expm1(dt * 1.2) / dt,
      })
      flow.swap()
    }
    // Heat falls off first, followed by the core and then the diffuse gas.
    const k = (-dt * 4.6) / linger
    const uDecay = [Math.exp(k / 0.8), Math.exp(k / 0.2), Math.exp(k / 1.2), 1]
    const velocity = { uVelocity: flow.read, uVelocityTexel: flow.read.texel }
    if (reduce) {
      advect(dye.write, { ...velocity, uSource: dye.read, uDt: 0, uDecay })
    } else {
      advect(forward, { ...velocity, uSource: dye.read, uDt: dt, uDecay: noDecay })
      advect(back, { ...velocity, uSource: forward, uDt: -dt, uDecay: noDecay })
      correct(dye.write, {
        ...velocity,
        uSource: dye.read,
        uSourceTexel: dye.read.texel,
        uForward: forward,
        uBack: back,
        uDt: dt,
        uDecay,
      })
    }
    dye.swap()
  }

  function render(s: Cursor) {
    const { dye, bloom } = maps
    const shade = {
      uColor: rgb(s.color),
      uSecondary: rgb(s.secondaryColor),
      uHotspot: s.hotspot,
      uIntensity: s.intensity,
      uDye: dye.read,
    }
    if (s.glow > 0) {
      prefilter(bloom[0], { ...shade, uDyeTexel: dye.read.texel })
      for (let i = 1; i < bloom.length; i++) {
        down(bloom[i], { uSource: bloom[i - 1], uSourceTexel: bloomSteps[i - 1] })
      }
      for (let i = bloom.length - 1; i > 0; i--) {
        up(bloom[i - 1], { uSource: bloom[i], uSourceTexel: bloomSteps[i] })
      }
    }
    display(null, {
      ...shade,
      uBloom: bloom[0],
      uGlow: (s.glow * 1.4) / bloom.length,
      uGrain: s.grain,
      uTime: clock,
      uWrap: Number(wrapped),
    })
  }

  function clear() {
    gpu.clearFlow(maps.flow.read)
    gpu.clearFlow(maps.pressure.read)
    gpu.clear(maps.dye.read)
  }

  return {
    press(p: Point) {
      if (taps.length < 3) taps.push(p)
    },
    reset() {
      if (maps) clear()
      taps.length = 0
      pen = null
      clock = quiet = turn = 0
      intro = fresh = true
      asleep = false
      rendered = undefined
    },
    draw({ dt, point, wrap, cursor: s }: Frame) {
      // Let a newly selected preset show its colors after the previous ink has faded.
      if (asleep && rendered?.preset !== s.preset) {
        intro = fresh = true
        clock = 0
      }
      if (intro && reduce && rendered === s && !point.active && !taps.length && wrapped === wrap)
        return false as const
      prepare(s.quality, wrap)
      const radius = Math.max(s.trailWidth / 2, (0.9 * H) / maps.dye.read.height)
      // Draw a real first stroke even when switching scenes while paused.
      if (fresh) {
        let a = preview(-0.55)
        for (let i = 1; i <= 8; i++) {
          const b = preview(-0.55 * (1 - i / 8))
          deposit(2, a.x, a.y, b.x, b.y, radius, [i * 0.58, i * i * 0.062, 0.62], 1, radius * 5 + 6)
          a = b
        }
        pen = { ...a, stroke: -1, vx: 0, vy: 0 }
        fresh = false
      }
      if (dt > 0) {
        clock += dt
        if (point.active || taps.length) intro = false
        if (intro && !reduce) {
          const { x, y } = preview(clock)
          follow(x, y, -1, radius, 1, dt)
        } else if (point.active) {
          follow(point.target.u * W, point.target.v * H, point.stroke, radius, s.followSpeed, dt)
        } else pen = null
        if (s.clickBurst) for (const tap of taps) burst(tap, radius)
        taps.length = 0
        if (asleep) return false as const
        if (!intro || !reduce) {
          quiet += dt
          if (quiet > s.linger * 1.2 + 0.9) {
            clear()
            gpu.clear(null)
            asleep = true
            return
          }
          const n = Math.ceil(dt * 30)
          for (let i = 0; i < n; i++) step(dt / n, s.linger)
        }
      }
      render(s)
      rendered = s
    },
  }
}
