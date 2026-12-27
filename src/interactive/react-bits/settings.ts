/* React Bits | David Haz | 6d8aba2 | Studio adaptation, see ../../../public/licenses/react-bits.md */
// The demo presets provide the starting values. Numeric controls edit the current
// look, independently for each scene, without rebuilding the GPU passes.
export const waves = {
  涌浪: {
    scale: 1.5,
    speed: 0.6,
    direction: 250,
    chop: 0.55,
    stretch: 0,
    glint: 0.7,
    contrast: 1.25,
    perspective: 0.55,
    fog: 0.55,
  },
  潮汐: {
    scale: 1.3,
    speed: 0.5,
    direction: 262,
    chop: 0.2,
    stretch: 0.12,
    glint: 0.45,
    contrast: 1.1,
    perspective: 0.5,
    fog: 0.4,
  },
  风暴: {
    scale: 0.55,
    speed: 1.6,
    direction: 236,
    chop: 1,
    stretch: 0.3,
    glint: 1.3,
    contrast: 1.8,
    perspective: 0.8,
    fog: 0.35,
  },
  信号: {
    scale: 0.85,
    speed: 1.2,
    direction: 180,
    chop: 0.6,
    stretch: 0.85,
    glint: 0.25,
    contrast: 1.2,
    perspective: 0,
    fog: 0,
  },
}

export const defaultSlats = {
  preset: '涌浪' as keyof typeof waves,
  ...waves.涌浪,
  color: '#A855F7',
  glintColor: '#FFFFFF',
  slatWidth: 10,
  slatHeight: 25,
  gap: 3,
  roundness: 0.75,
  // Leave a visible wake across several LED strips at the default wrap scale.
  cursorSize: 52,
  cursorStrength: 1.15,
  swirl: 0.2,
  trail: 1.4,
  lean: 0.35,
}

const classic = {
  colors: ['#F2F5FF', '#7FB2FF', '#2F6BFF'],
  colorSpread: 1,
  colorSpeed: 0.15,
  lines: 5,
  layers: 3,
  twist: 1,
  direction: '顺时针',
  speed: 1,
  spin: 0.2,
  thickness: 2.2,
  warp: 0.5,
  streaks: 0.6,
  depth: 1,
  blur: 0.35,
  glow: 0.6,
}

export const spirals = {
  经典: classic,
  余烬: { ...classic, colors: ['#FFF4E6', '#FFB057', '#FF5A1F'], twist: 0.8, warp: 0.7 },
  极光: {
    ...classic,
    colors: ['#EAFFF7', '#4FF0C0', '#2F7BFF'],
    colorSpread: 1.6,
    lines: 6,
    streaks: 0.8,
  },
  旋涡: {
    ...classic,
    lines: 8,
    layers: 4,
    twist: 1.8,
    speed: 1.8,
    spin: 0.4,
    thickness: 1.4,
    blur: 0.2,
  },
  漂流: {
    ...classic,
    lines: 3,
    twist: 0.55,
    speed: 0.45,
    spin: 0.08,
    thickness: 3,
    warp: 1,
    blur: 0.9,
    glow: 0.9,
  },
  单色: { ...classic, colors: ['#FFFFFF'], lines: 6, layers: 2, streaks: 0.85, glow: 0.35, blur: 0 },
}

export const defaultSpiral = {
  preset: '经典' as keyof typeof spirals,
  ...classic,
  mouseStrength: 1,
}

// A wider pen than the web demo keeps the moving core visible between trusses.
const comet = {
  color: '#5F8BFF',
  secondaryColor: '#424EFF',
  intensity: 1.3,
  trailWidth: 12,
  linger: 1.4,
  glow: 1.2,
  hotspot: 0.8,
  followSpeed: 0.6,
  grain: 0,
}

export const glowLooks = {
  彗星: comet,
  余烬: { ...comet, color: '#FFB347', secondaryColor: '#FF3B1A', linger: 1.1 },
  极光: { ...comet, color: '#5EFFC4', secondaryColor: '#2A8CFF', linger: 2.4, glow: 1.5 },
  烟雾: {
    ...comet,
    color: '#FFFFFF',
    secondaryColor: '#9A9AA8',
    linger: 2.6,
    intensity: 0.9,
    hotspot: 0.4,
    glow: 0.6,
  },
  离子: {
    ...comet,
    color: '#7FF3FF',
    secondaryColor: '#3A5BFF',
    trailWidth: 7,
    linger: 1,
    intensity: 1.6,
  },
  丝绸: { ...comet, trailWidth: 22, linger: 2, glow: 1.6, hotspot: 0.4 },
}

export const defaultCursor = {
  preset: '彗星' as keyof typeof glowLooks,
  ...comet,
  quality: '高' as '低' | '中' | '高',
  clickBurst: true,
}

export type Slats = typeof defaultSlats
export type Spiral = typeof defaultSpiral
export type Cursor = typeof defaultCursor
export type SceneSettings = { slats: Slats; spiral: Spiral; cursor: Cursor }
