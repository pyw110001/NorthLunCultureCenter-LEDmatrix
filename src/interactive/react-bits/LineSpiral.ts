/* React Bits | David Haz | 6d8aba2 | Studio adaptation, see ../../../public/licenses/react-bits.md */
import { type Surface, type Frame, rgb } from './surface'
import { SCENE, DOWN, SHRINK, BLUR, UP, COMPOSITE, MAX_PULSES } from './spiralShaders'

const PULSE_SECONDS = 2.2
const BLOOM_LEVELS = 4

function initial() {
  return {
    clock: 0,
    travel: 2,
    spin: 0,
    wave: 0,
    streak: 0,
    hue: 0,
    surge: 0,
    look: { x: 0, y: 0, vx: 0, vy: 0 },
    cursor: { x: 0, y: 0, active: false, glow: 0, energy: 0 },
    trail: { x: 0, y: 0 },
    drag: { x: 0, y: 0 },
    pulses: [] as number[],
  }
}

export function build(gpu: Surface) {
  const { width, height } = gpu
  const aspect = width / height
  const scene = gpu.pass(SCENE),
    down = gpu.pass(DOWN),
    shrink = gpu.pass(SHRINK)
  const blur = gpu.pass(BLUR),
    up = gpu.pass(UP),
    composite = gpu.pass(COMPOSITE)
  const image = gpu.target(width, height)
  const levels = Array.from({ length: BLOOM_LEVELS }, (_, i) => {
    const w = Math.round(width / 2 ** (i + 1)),
      h = Math.round(height / 2 ** (i + 1))
    return { a: gpu.target(w, h), b: gpu.target(w, h), size: [w, h] }
  })
  const pulseData = new Float32Array(MAX_PULSES * 4)
  const uRes = [width, height]
  let state = initial()

  function advance({ dt, spiral: s, point, wrap }: Frame) {
    const { look, cursor, trail, drag } = state
    state.clock += dt
    state.surge *= Math.exp(-dt / 0.5)
    state.travel += dt * s.speed * (1 + state.surge * 3) * 1.6
    state.spin += dt * s.spin * (1 + state.surge * 2)
    state.hue += dt * s.colorSpeed * 0.1
    state.wave += dt * (0.45 + Math.abs(s.speed) * 0.2)
    state.streak += dt * (0.8 + state.surge * 2)
    while (state.pulses.length && state.clock - state.pulses[0] >= PULSE_SECONDS) state.pulses.shift()
    const goalX = Math.sin(state.clock * 0.21) * 0.025 * aspect
    const goalY = Math.sin(state.clock * 0.17 + 1.3) * 0.025
    look.vx += (24 * (goalX - look.x) - 9 * look.vx) * dt
    look.vy += (24 * (goalY - look.y) - 9 * look.vy) * dt
    look.x += look.vx * dt
    look.y += look.vy * dt

    // Follow the short path across the rear seam, without tugging the whole field.
    const distance = (x: number) => (wrap ? x - Math.round(x / aspect) * aspect : x)
    const x = (point.u - 0.5) * aspect,
      y = 0.5 - point.v
    if (point.active && !cursor.active) {
      cursor.x = trail.x = x
      cursor.y = trail.y = y
    }
    cursor.active = point.active
    if (point.active) {
      const follow = 1 - Math.exp(-dt / 0.06)
      const dx = distance(x - cursor.x) * follow,
        dy = (y - cursor.y) * follow
      cursor.x = distance(cursor.x + dx)
      cursor.y += dy
      const speed = Math.hypot(dx, dy) / dt
      cursor.energy += (Math.min(1, speed * 0.8) - cursor.energy) * (1 - Math.exp(-dt / 0.25))
    } else cursor.energy *= Math.exp(-dt / 0.4)
    const lag = 1 - Math.exp(-dt / 0.22)
    trail.x = distance(trail.x + distance(cursor.x - trail.x) * lag)
    trail.y += (cursor.y - trail.y) * lag
    const limit = 0.032 * Math.min(s.mouseStrength, 2) * cursor.glow
    const pullX = distance(cursor.x - trail.x) * 0.7,
      pullY = (cursor.y - trail.y) * 0.7
    const scale = Math.min(1, limit / Math.max(1e-6, Math.hypot(pullX, pullY)))
    drag.x = pullX * scale
    drag.y = pullY * scale
    cursor.glow += (+point.active - cursor.glow) * (1 - Math.exp(-dt / 0.3))
  }

  function draw(frame: Frame) {
    if (frame.dt > 0) advance(frame)
    const { spiral: s, wrap } = frame
    const { look, cursor, drag } = state
    const reach = 12 * s.depth
    const turn = s.direction === '逆时针' ? 1 : -1
    pulseData.fill(0)
    state.pulses.forEach((start, i) => {
      const age = state.clock - start
      pulseData[i * 4] = Math.log(reach) - age * 1.9
      pulseData[i * 4 + 1] = 6 * (1 - age / PULSE_SECONDS) ** 2
      pulseData[i * 4 + 3] = 1
    })
    const lens = cursor.glow * Math.min(0.3, 0.12 * s.mouseStrength)
    const lift = cursor.glow * s.mouseStrength * (0.25 + 0.45 * cursor.energy)
    scene(image, {
      uRes,
      uLook: [look.x, look.y],
      uFocal: 0.9,
      uTravel: state.travel,
      uSpin: state.spin * turn,
      uTwist: s.twist * 2.6 * turn,
      uLines: s.lines,
      uLayers: s.layers,
      uWidth: 0.0075 * s.thickness,
      uWarp: s.warp * 0.4,
      uWave: state.wave,
      uReach: reach,
      uBlur: s.blur,
      uSpread: s.colorSpread,
      uHue: state.hue,
      uStreaks: s.streaks,
      uStreakPhase: state.streak,
      uColors: s.colors.flatMap(rgb),
      uColorCount: s.colors.length,
      uPulses: pulseData,
      uCursor: [cursor.x, cursor.y, lift, lens],
      uDrag: [drag.x, drag.y],
      uWrap: +wrap,
    })

    // Keep the tunnel's internal bloom separate from the venue's LED halo.
    const uExposure = 2.6
    let source = image
    for (const { a, b, size } of levels) {
      const reduce = source === image ? down : shrink
      reduce(a, { uSource: source, uTexel: [1 / source.width, 1 / source.height], uExposure })
      blur(b, { uSource: a, uStep: [1 / a.width, 0], uSize: size })
      blur(a, { uSource: b, uStep: [0, 1 / a.height], uSize: size })
      source = a
    }
    for (let i = levels.length - 2; i >= 0; i--) {
      const { a, b, size } = levels[i]
      up(b, { uSource: source, uBase: a, uSize: size })
      source = b
    }
    composite(null, { uScene: image, uBloom: source, uRes, uExposure, uGlow: s.glow * 0.6 })
  }

  return {
    draw,
    press() {
      state.surge = Math.min(1.5, state.surge + 1)
      state.pulses.push(state.clock)
      if (state.pulses.length > MAX_PULSES) state.pulses.shift()
    },
    reset() {
      state = initial()
    },
  }
}
