import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { defaults, type Arena } from '../scene/arena'
import { asset } from '../asset'
import { SoftFluid } from './fluid/SoftFluid'
import { PointerEnvelope, containedPoint } from './input'
import { Mixer } from './Mixer'
import { ParticleFieldSession, projectControl, useParticleField } from './particles/session'
import type { FieldMedia } from './particles/types'
import { initialChromaSession } from './chroma/session'
import { AudioEngine } from './chroma/audioEngine'
import type { ParticleData } from './chroma/imageAnalysis'
import type { ParticleEngine } from './chroma/particleEngine'
import type { WebGPUFluidEngine } from './fluid/WebGPUFluidEngine'
import { DEFAULT_FLUID_COLORS, type FluidPaletteType } from './fluid/fluidPalettes'
import { defaultCursor, defaultSlats, defaultSpiral } from './react-bits/settings'
import type { LiveScene } from './react-bits/surface'

export const effectNames = {
  fluid: '流光粒子',
  chroma: '色彩粒子场',
  field: '粒子流场',
  'micro-slats': '微光格栅',
  'line-spiral': '螺旋光轨',
  'glow-cursor': '辉光指针',
} as const
export type Kind = keyof typeof effectNames

const sceneModules = {
  'micro-slats': () => import('./react-bits/MicroSlats'),
  'line-spiral': () => import('./react-bits/LineSpiral'),
  'glow-cursor': () => import('./react-bits/GlowCursor'),
}

function initialKind(): Kind {
  const id = new URLSearchParams(location.search).get('interactive')
  return id && Object.hasOwn(effectNames, id) ? (id as Kind) : 'field'
}
const original = {
  palette: 'warm3000' as FluidPaletteType,
  customColors: DEFAULT_FLUID_COLORS,
  gravity: -9.8,
  viscosityStrength: 0.85,
  particleRadius: 3.5,
  particleCount: 3000,
}
const initialMap = { ...defaults, wrap: true, brightness: 150, glow: 65 }
const W = matchMedia('(max-width:600px)').matches ? 768 : 1440
const H = W / 2
export function useParticles(arena: Arena, originalView: boolean, rotate: boolean, active: boolean) {
  const [kind, choose] = useState<Kind>(initialKind)
  const [mapping, setMap] = useState(initialMap)
  const [paused, pause] = useState(false)
  const [fluid, setFluid] = useState(original)
  const [chroma, setChroma] = useState(initialChromaSession.controls)
  const [slats, setSlats] = useState(defaultSlats)
  const [spiral, setSpiral] = useState(defaultSpiral)
  const [cursor, setCursor] = useState(defaultCursor)
  const [image, setImage] = useState<{ name: string; data: ParticleData }>()
  const [sound, setSound] = useState({ sensitivity: 0.55, smoothing: 0.58 })
  const [audio] = useState(() => new AudioEngine())
  const [track, setTrack] = useState(() => audio.getState())
  const [field] = useState(() => new ParticleFieldSession())
  const state = useParticleField(field)
  const [error, report] = useState('')
  const [compatible, compatibility] = useState(false)
  const [loading, busy] = useState(true)
  const [retry, restart] = useState(0)
  const screen = useRef<HTMLCanvasElement>(null)
  const thumb = useRef<HTMLCanvasElement>(null)
  async function toggleSound() {
    if (paused) pause(false)
    resumeSound.current = false
    try {
      await audio.togglePlayback()
    } catch {
      report('无法播放音频文件')
    }
  }
  async function removeTrack() {
    await audio.turnOff()
    setTrack(audio.getState())
    resumeSound.current = false
  }
  const mixer = useRef<Mixer | null>(null)
  const liveFluid = useRef<WebGPUFluidEngine | SoftFluid | null>(null)
  const liveChroma = useRef<ParticleEngine | null>(null)
  const liveScene = useRef<LiveScene | null>(null)
  const pointer = useRef(new PointerEnvelope())
  const latest = useRef({ paused, sound, fluid, chroma, mapping, image, slats, spiral, cursor })
  const request = useRef(0)
  const previous = useRef({
    wrap: mapping.wrap,
    mode: chroma.mode,
    palette: fluid.palette,
    theme: state.theme,
    mono: state.monochrome,
    preset: state.preset,
    wave: slats.preset,
    tunnel: spiral.preset,
    glowLook: cursor.preset,
    direction: spiral.direction,
  })
  const resumeSound = useRef(false)
  useLayoutEffect(() => {
    latest.current = { paused, sound, fluid, chroma, mapping, image, slats, spiral, cursor }
  })
  // Switching modes keeps the chosen effect and its controls. Cut only the
  // active render loop, GPU resources, streams and listeners when hidden.
  useEffect(
    () => () => {
      void audio.dispose()
    },
    [audio],
  )
  useEffect(() => {
    if (!active) return
    const mix = new Mixer(arena, screen.current!, thumb.current!)
    mixer.current = mix
    return () => {
      request.current++
      mix.dispose()
      mixer.current = null
    }
  }, [arena, active])
  useEffect(() => {
    if (!active) return
    const last = previous.current
    if (last.wrap !== mapping.wrap && !originalView) mixer.current?.invalidate()
    last.wrap = mapping.wrap
    arena.settings(mapping)
  }, [active, arena, mapping, originalView])
  useLayoutEffect(() => {
    const last = previous.current
    const changed =
      last.mode !== chroma.mode ||
      last.palette !== fluid.palette ||
      last.theme !== state.theme ||
      last.mono !== state.monochrome ||
      last.wave !== slats.preset ||
      last.tunnel !== spiral.preset ||
      last.glowLook !== cursor.preset ||
      last.direction !== spiral.direction ||
      (paused && last.preset !== state.preset)
    if (changed) mixer.current?.freeze()
    Object.assign(last, {
      mode: chroma.mode,
      palette: fluid.palette,
      theme: state.theme,
      mono: state.monochrome,
      preset: state.preset,
      wave: slats.preset,
      tunnel: spiral.preset,
      glowLook: cursor.preset,
      direction: spiral.direction,
    })
  }, [
    chroma.mode,
    fluid.palette,
    state.theme,
    state.monochrome,
    state.preset,
    paused,
    slats.preset,
    spiral.preset,
    cursor.preset,
    spiral.direction,
  ])
  useEffect(() => {
    liveFluid.current?.updateConfig(fluid)
    liveChroma.current?.setControls(chroma)
    mixer.current?.invalidate()
  }, [fluid, chroma])
  useEffect(() => {
    if (image && liveChroma.current) {
      mixer.current?.freeze()
      liveChroma.current.setData(image.data)
      mixer.current?.invalidate()
    }
  }, [image])
  useEffect(() => {
    if (paused) {
      liveFluid.current?.pause()
      liveFluid.current?.stop()
    } else {
      liveFluid.current?.resume()
      liveFluid.current?.start()
    }
    liveChroma.current?.setPlaying(!paused)
    field.update({ paused })
    mixer.current?.invalidate()
  }, [paused, field])

  async function input(file: File) {
    report('')
    if (file.type.startsWith('audio/')) {
      choose('chroma')
      pause(false)
      try {
        await audio.useFile(file)
        setTrack(audio.getState())
      } catch {
        report('无法播放音频文件')
      }
      return
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 25 * 1024 * 1024) {
      report('请选择 25 MB 以内的 JPG、PNG、WebP 或音频文件')
      return
    }
    const token = ++request.current
    choose('chroma')
    try {
      const { analyzeImage } = await import('./chroma/imageAnalysis')
      const data = await analyzeImage(file)
      if (token === request.current) setImage({ name: file.name, data })
    } catch {
      if (token === request.current) report('图片读取失败')
    }
  }
  useEffect(() => {
    if (!active) return
    const drop = (e: Event) => void input((e as CustomEvent<File>).detail)
    window.addEventListener('particle-file', drop)
    return () => window.removeEventListener('particle-file', drop)
  }, [audio, active])

  useEffect(() => {
    if (!active) return
    const mix = mixer.current!
    const abort = new AbortController()
    const { signal } = abort
    let source: FieldMedia | null = null,
      frame = 0,
      last = 0,
      poll = 0,
      ready = false
    let stream: MediaStream | undefined, video: HTMLVideoElement | undefined
    let drawnSettings: typeof slats | typeof spiral | typeof cursor | undefined
    const effect = new PointerEnvelope()
    pointer.current = effect
    report('')
    busy(true)
    compatibility(false)
    const fail = (message: string) => {
      if (signal.aborted) return
      report(message)
      busy(false)
      if (message && !ready) mix.standby()
    }
    const fluidFailure = '流光粒子需要 WebGPU，请检查硬件加速或选择其他效果'
    const loadScene =
      kind === 'fluid' || kind === 'field' || kind === 'chroma' ? null : sceneModules[kind]
    const startFailure =
      kind === 'fluid' ? fluidFailure : loadScene ? '无法启动 WebGL 2 光效' : '无法启动画布'
    const start = async () => {
      if (loadScene) {
        const [{ createScene }, { build }] = await Promise.all([
          import('./react-bits/surface'),
          loadScene(),
        ])
        if (signal.aborted) return
        const scene = createScene(W, H, build)
        liveScene.current = scene
        source = scene.gpu.canvas
        source.addEventListener(
          'webglcontextlost',
          () => {
            cancelAnimationFrame(frame)
            mix.freeze()
            fail('图形上下文已丢失')
          },
          { signal },
        )
        return
      }
      if (kind === 'field') {
        field.setEnvironment(true, false)
        return
      }
      if (kind === 'chroma') {
        const [{ ParticleEngine }, { analyzeImage }, demo] = await Promise.all([
          import('./chroma/particleEngine'),
          import('./chroma/imageAnalysis'),
          latest.current.image
            ? null
            : fetch(asset('effects/chroma.webp'), { signal }).then((r) => r.blob()),
        ])
        if (signal.aborted) return
        if (demo && !latest.current.image) {
          const data = await analyzeImage(demo)
          if (signal.aborted) return
          if (!latest.current.image) setImage((prev) => prev ?? { name: '', data })
        }
        const engine = new ParticleEngine(
          document.createElement('div'),
          (msg) => fail(msg ? '图形上下文已丢失' : ''),
          1,
          { width: W, height: H },
        )
        liveChroma.current = engine
        engine.setControls(latest.current.chroma)
        engine.setPlaying(!latest.current.paused)
        if (latest.current.image) engine.setData(latest.current.image.data)
        source = engine.canvas
        return
      }
      const { WebGPUFluidEngine } = await import('./fluid/WebGPUFluidEngine')
      if (signal.aborted) return
      const canvas = document.createElement('canvas')
      canvas.width = W
      canvas.height = H
      const engine = new WebGPUFluidEngine(latest.current.fluid)
      liveFluid.current = engine
      engine.onFailure = () => fail(fluidFailure)
      try {
        await engine.init(canvas)
      } catch {
        if (signal.aborted) return
        engine.destroy()
        const compat = new SoftFluid(W, H, latest.current.fluid)
        liveFluid.current = compat
        compatibility(true)
        source = compat.canvas
        if (!latest.current.paused) compat.start()
        return
      }
      if (signal.aborted) return
      engine.updateConfig(latest.current.fluid)
      if (latest.current.paused) engine.pause()
      stream = canvas.captureStream(30)
      const track = stream.getVideoTracks()[0]
      track.addEventListener('ended', () => fail(fluidFailure), { signal })
      video = document.createElement('video')
      video.muted = true
      video.playsInline = true
      video.srcObject = stream
      engine.start()
      await video.play()
      if (!signal.aborted) {
        source = video
        if (latest.current.paused) engine.stop()
      }
    }
    if (new URLSearchParams(location.search).has('qa')) {
      const qa = window as Window & { particlesQA?: unknown }
      qa.particlesQA = { field: field.diagnostics, effect, kind, arena, audio }
      signal.addEventListener('abort', () => {
        delete qa.particlesQA
      })
    }
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      if (document.hidden) return
      // Skip expensive fluid and bloom passes if the mixer would drop this frame.
      // Accumulate time until the next displayed frame so motion stays in sync.
      if (loadScene && source && !mix.needsFrame(source, now)) return
      const dt = Math.max(0, Math.min((now - last) / 1000, 0.06))
      last = now
      const point = effect.sample(dt, latest.current.mapping.wrap)
      const { u, v, pressure, hover, strength, burst } = point
      const scene = liveScene.current
      let unchanged = latest.current.paused
      if (scene) {
        if (!scene.gpu.ready()) return
        const { slats, spiral, cursor, paused, mapping } = latest.current
        const settings = kind === 'glow-cursor' ? cursor : kind === 'micro-slats' ? slats : spiral
        if (!paused || drawnSettings !== settings) {
          try {
            const drawn = scene.draw({
              dt: paused ? 0 : dt,
              point,
              wrap: mapping.wrap,
              slats,
              spiral,
              cursor,
            })
            if (drawn === false) unchanged = true
          } catch (error) {
            console.error(error)
            cancelAnimationFrame(frame)
            mix.freeze()
            fail(startFailure)
            return
          }
          if (settings !== drawnSettings) mix.invalidate()
          drawnSettings = settings
        }
      }
      if (source && liveFluid.current) liveFluid.current.setNormalizedPointer(u, v, strength)
      if (kind === 'field') {
        field.setPointer(u, v, pressure, hover)
        const snapshot = field.getSnapshot()
        if (snapshot.error === 'Canvas unavailable') {
          if (!ready) fail('无法启动画布')
          return
        }
        source = snapshot.media
      }
      if (liveChroma.current) {
        const engine = liveChroma.current
        const { sensitivity, smoothing } = latest.current.sound
        engine.setPointer(u, v, pressure, hover, burst)
        engine.setAudio(audio.update(sensitivity, smoothing, dt))
        if (now - poll > 150) {
          poll = now
          const next = audio.getState()
          if (next.mode === 'file')
            setTrack((old) =>
              old.playing === next.playing &&
              old.currentTime === next.currentTime &&
              old.duration === next.duration
                ? old
                : next,
            )
        }
        if (!latest.current.image || !engine.hasFrame) return
      }
      if (source && mix.frame(source, now, unchanged) && !ready) {
        ready = true
        busy(false)
      }
    }
    const visibility = () => {
      if (document.hidden) {
        effect.leave()
        liveFluid.current?.stop()
      } else if (!latest.current.paused) liveFluid.current?.start()
      if (kind === 'field') field.setEnvironment(!document.hidden, false)
    }
    document.addEventListener('visibilitychange', visibility, { signal })
    const unsubscribe = field.subscribeFrame(() => mix.invalidate())
    void start().catch((error) => {
      if (loadScene && !signal.aborted) console.error(error)
      fail(startFailure)
    })
    frame = requestAnimationFrame(draw)
    const timeout = setTimeout(() => {
      if (!ready) fail(startFailure)
    }, 10000)
    return () => {
      abort.abort()
      clearTimeout(timeout)
      cancelAnimationFrame(frame)
      unsubscribe()
      if (mixer.current === mix) mix.freeze()
      source = null
      stream?.getTracks().forEach((t) => t.stop())
      if (video) {
        video.pause()
        video.srcObject = null
      }
      liveFluid.current?.destroy()
      liveFluid.current = null
      liveChroma.current?.dispose()
      liveChroma.current = null
      liveScene.current?.gpu.dispose()
      liveScene.current = null
      if (kind === 'field') field.dispose()
      if (kind === 'chroma') {
        if (audio.getState().playing) void audio.togglePlayback()
        setTrack(audio.getState())
        resumeSound.current = false
      }
    }
  }, [active, arena, kind, field, audio, retry])

  useEffect(() => {
    if (!active) return
    const input = pointer.current
    const controller = new AbortController()
    const options = { signal: controller.signal }
    arena.setInteraction(!rotate && !originalView)
    const leave = () => input.leave()
    function wire(node: HTMLCanvasElement, venue: boolean) {
      const move = (e: PointerEvent) => {
        const box = node.getBoundingClientRect()
        const p = venue
          ? arena.mediaPoint(e.clientX, e.clientY)
          : node === thumb.current
            ? { u: (e.clientX - box.left) / box.width, v: (e.clientY - box.top) / box.height }
            : containedPoint(e.clientX, e.clientY, box)
        if (!p || p.u < 0 || p.u > 1 || p.v < 0 || p.v > 1) {
          leave()
          return
        }
        input.point(p, e.buttons)
        if (kind === 'field' && field.getSnapshot().preset === 'classic' && e.buttons)
          field.update({ control: projectControl(p.u * 2 - 1, 1 - p.v * 2) })
        return p
      }
      node.addEventListener(
        'pointerdown',
        (e) => {
          node.setPointerCapture(e.pointerId)
          const p = move(e)
          // A touch can begin and end between frames. Dispatch exactly one pulse on down.
          if (p && e.button === 0 && !latest.current.paused) liveScene.current?.press(p)
        },
        options,
      )
      node.addEventListener('pointermove', move, options)
      node.addEventListener('pointerup', (e) => (e.pointerType === 'touch' ? leave() : move(e)), options)
      node.addEventListener('pointercancel', leave, options)
      node.addEventListener('pointerleave', leave, options)
      node.addEventListener('contextmenu', (e) => e.preventDefault(), options)
    }
    if (!rotate && !originalView) wire(arena.canvas, true)
    wire(screen.current!, false)
    wire(thumb.current!, false)
    window.addEventListener('blur', leave, options)
    return () => {
      controller.abort()
      leave()
      arena.setInteraction(false)
    }
  }, [active, arena, kind, field, rotate, originalView, retry])

  function toggle() {
    if (kind === 'chroma') {
      const playing = audio.getState().playing
      if (!paused) resumeSound.current = playing
      if ((!paused && playing) || (paused && resumeSound.current && !playing))
        void audio.togglePlayback().catch(() => report('无法播放音频文件'))
    }
    pause(!paused)
  }
  function reset() {
    mixer.current?.freeze()
    pointer.current.leave()
    if (kind === 'fluid') {
      setFluid(original)
      liveFluid.current?.resetSimulation()
    }
    if (kind === 'chroma') {
      setChroma(initialChromaSession.controls)
      setSound({ sensitivity: 0.55, smoothing: 0.58 })
      liveChroma.current?.reset()
      audio.seek(0)
    }
    if (kind === 'field') field.reset()
    if (kind === 'micro-slats') setSlats({ ...defaultSlats })
    if (kind === 'line-spiral') setSpiral({ ...defaultSpiral })
    if (kind === 'glow-cursor') setCursor({ ...defaultCursor })
    liveScene.current?.reset()
    setMap(initialMap)
  }
  return {
    kind,
    choose,
    paused,
    toggle,
    fluid,
    setFluid,
    chroma,
    setChroma,
    slats,
    setSlats,
    spiral,
    setSpiral,
    cursor,
    setCursor,
    field,
    state,
    sound,
    setSound,
    track,
    audio,
    image,
    input,
    screen,
    thumb,
    removeTrack,
    toggleSound,
    error,
    compatible,
    report,
    loading,
    mapping,
    setMap,
    reset,
    retry: () => restart((n) => n + 1),
    width: W,
    height: H,
  }
}
