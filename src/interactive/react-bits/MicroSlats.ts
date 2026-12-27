/* React Bits | David Haz | 6d8aba2 | Studio adaptation, see ../../../public/licenses/react-bits.md */
import type { Point } from '../input'
import { type Surface, type Frame, rgb } from './surface'
import { projection } from './fluid'
import { fluidVertex, advectFragment } from './fluidShaders'
import * as shader from './slatShaders'

const FORCE = 6900
const JETS = 3
const STEPS = 16

export function build(gpu: Surface) {
  // Keep the same slat count and cursor footprint at both studio resolutions.
  const width = 1200,
    height = 600
  const aspect = width / height
  const w = 192,
    h = 96
  const uTexel = [1 / w, 1 / h]
  const pass = (src: string) => gpu.pass(src, fluidVertex)
  const splat = pass(shader.splatFragment)
  const curl = pass(shader.curlFragment)
  const vortex = pass(shader.vorticityFragment)
  const { project } = projection(gpu, STEPS)
  const advect = pass(advectFragment)
  const waves = gpu.pass(shader.fieldFragment)
  const slats = gpu.pass(shader.slatFragment)

  const texture = () => gpu.target(w, h, 'fluid')
  const pair = () => gpu.pair(w, h, 'fluid')
  const flow = pair(),
    ink = pair(),
    pressureMap = pair()
  const divergenceMap = texture(),
    curlMap = texture()
  const maps = [
    flow.read,
    flow.write,
    ink.read,
    ink.write,
    pressureMap.read,
    pressureMap.write,
    divergenceMap,
    curlMap,
  ]
  let grid: ReturnType<Surface['target']> | undefined
  let time = 0,
    remaining = 0,
    turn = 0
  let last: Point | null = null
  let wrapped: boolean | undefined
  const taps: Point[] = []

  function inject(pair: typeof flow, u: number, v: number, x: number, y: number, radius: number) {
    splat(pair.write, {
      uTexel,
      uTarget: pair.read,
      uAspect: aspect,
      uPoint: [u, v],
      uValue: [x, y],
      uRadius: radius,
      uWrap: Number(wrapped),
    })
    pair.swap()
  }

  function stir({ dt, wrap, point, slats: s }: Frame) {
    const radius = (s.cursorSize / height) ** 2 * 0.35
    if (point.active && last) {
      let dx = point.u - last.u
      if (wrap) dx -= Math.round(dx)
      const dy = last.v - point.v
      if (Math.hypot(dx * aspect, dy) > 0.00005) {
        const u = point.u,
          v = 1 - point.v
        inject(flow, u, v, dx * aspect * FORCE, dy * FORCE, radius)
        inject(ink, u, v, 128 * 0.13 * dt * 60, 0, radius)
        remaining = Math.max(1.5, s.trail * 5)
      }
    }
    last = point.active ? point : null
    for (const tap of taps) {
      turn += 2.39996
      const jet = radius * 0.55
      const reach = Math.sqrt(jet * 0.5) * 1.9
      const push = FORCE * 0.08 * Math.SQRT1_2
      for (let i = 0; i < JETS; i++) {
        const angle = turn + (i / JETS) * Math.PI * 2
        const dx = Math.cos(angle),
          dy = Math.sin(angle)
        const u = tap.u + (dx * reach) / aspect,
          v = 1 - tap.v + dy * reach
        inject(flow, u, v, (dx - dy) * push, (dy + dx) * push, jet)
        inject(ink, u, v, 128 * 0.75, 0, jet)
      }
      inject(ink, tap.u, 1 - tap.v, 128 * 0.45, 0, radius)
      remaining = Math.max(1.5, s.trail * 5)
    }
    taps.length = 0
  }

  function step(dt: number, { slats: s, wrap }: Frame) {
    if (s.swirl > 0) {
      curl(curlMap, { uTexel, uVelocity: flow.read })
      vortex(flow.write, { uTexel, uVelocity: flow.read, uCurl: curlMap, uSwirl: s.swirl * 40, uDt: dt })
      flow.swap()
    }
    project(flow, pressureMap, divergenceMap, dt, wrap)
    const uFade = 1 / s.trail
    advect(flow.write, { uTexel, uVelocity: flow.read, uSource: flow.read, uDt: dt, uFade: uFade * 1.4 })
    flow.swap()
    advect(ink.write, { uTexel, uVelocity: flow.read, uSource: ink.read, uDt: dt, uFade })
    ink.swap()
  }

  function draw(frame: Frame) {
    const { slats: s, dt, wrap } = frame
    if (wrap !== wrapped) {
      wrapped = wrap
      for (const map of maps) gpu.wrap(map, wrap)
      last = null
    }
    if (dt > 0) {
      time += dt * s.speed
      stir(frame)
      if (remaining > 0) {
        const count = Math.ceil(dt * 30)
        for (let i = 0; i < count; i++) step(dt / count, frame)
        remaining -= dt
        if (remaining <= 0) for (const map of maps) gpu.clearFlow(map)
      }
    }

    const { slatWidth: sw, slatHeight: sh, gap } = s
    const pitchX = sw + gap,
      pitchY = sh + gap
    const cols = Math.ceil((width + gap) / pitchX) + 1
    const rows = Math.ceil((height + gap) / pitchY) + 1
    if (!grid || grid.width !== cols || grid.height !== rows) {
      if (grid) gpu.free(grid)
      grid = gpu.target(cols, rows, 'grid')
    }
    const layout = {
      uSize: [width, height],
      uGrid: [cols, rows, pitchX, pitchY],
      uSlat: [sw, sh],
      uOrigin: [(width - cols * pitchX + gap) / 2, (height - rows * pitchY + gap) / 2],
    }
    waves(grid, {
      ...layout,
      uTime: time,
      uScale: s.scale,
      uDirection: (s.direction * Math.PI) / 180,
      uChop: s.chop,
      uStretch: s.stretch,
      uGlint: s.glint,
      uContrast: s.contrast,
      uPerspective: s.perspective,
      uFog: s.fog,
      uFluid: +(remaining > 0),
      tVelocity: flow.read,
      tInk: ink.read,
      uFluidTexel: uTexel,
      uInk: s.cursorStrength,
      uLean: s.lean,
    })
    const tilt = Math.min(0.42, Math.asin(Math.min(1, (pitchX * 3 - sw) / sh)))
    slats(null, {
      ...layout,
      uDpr: gpu.width / width,
      tField: grid,
      uRound: s.roundness,
      uTilt: remaining > 0 && s.lean > 0 ? tilt : 0,
      uColor: rgb(s.color),
      uGlintColor: rgb(s.glintColor),
    })
  }

  return {
    draw,
    press(point: Point) {
      if (taps.length === 3) taps.shift()
      taps.push(point)
    },
    reset() {
      last = null
      time = remaining = turn = taps.length = 0
      for (const map of maps) gpu.clearFlow(map)
    },
  }
}
