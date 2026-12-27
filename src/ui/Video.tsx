import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  CircleStop,
  LoaderCircle,
  Monitor,
  Pause,
  Play,
  Repeat2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { asset } from '../asset'
import { DesktopSource } from '../components/DesktopSource'
import { useDesktop } from '../hooks/useDesktop'
import { sampleDesktop } from '../lib/desktop'
import { defaults, type Settings, type Quality } from '../scene/arena'
import { asPNG, seconds, type WorkspaceProps } from './shared'
import { IconButton, Mapping, Choose, fill } from './Controls'

export const shows = [
  { id: 'Tide', title: '潮汐光谱', brightness: 115, glow: 40 },
  { id: 'Onsite', title: '现场灯幕 · 实拍采样', brightness: 112, glow: 43 },
  { id: 'DragonV2', title: '金龙贺岁', brightness: 116, glow: 60 },
  { id: 'FlightV2', title: '球类飞驰', brightness: 114, glow: 37 },
  { id: 'Rise', title: '光之上升', brightness: 100, glow: 35 },
] as const

type Show = (typeof shows)[number]
type Clip = { video: HTMLVideoElement; id: string; title: string; url?: string }
const onsite = shows.find((s) => s.id === 'Onsite')!
const initial = shows.find((s) => s.id === new URLSearchParams(location.search).get('video')) ?? shows[0]

function release(clip: Clip | null) {
  if (!clip) return
  clip.video.pause()
  clip.video.removeAttribute('src')
  clip.video.load()
  if (clip.url) URL.revokeObjectURL(clip.url)
}

// The reference follows the playback clock of the extracted signal.
// Match seeks and paused frames exactly. Let the browser decode normally on
// playback, correcting drift if it exceeds two frames or the source loops.
function SiteReference({ source }: { source: HTMLVideoElement }) {
  const player = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const clip = player.current!
    const life = new AbortController()
    const sync = (e?: Event) => {
      if (clip.readyState < 1) return
      clip.loop = source.loop
      clip.playbackRate = source.playbackRate
      if (
        source.paused ||
        e?.type === 'seeked' ||
        Math.abs(clip.currentTime - source.currentTime) > 2 / 30
      ) {
        clip.currentTime = source.currentTime
      }
      if (source.paused || source.ended) clip.pause()
      else if (clip.paused) void clip.play().catch(() => {})
    }
    for (const event of ['play', 'pause', 'ratechange', 'seeked', 'ended', 'timeupdate']) {
      source.addEventListener(event, sync, { signal: life.signal })
    }
    clip.addEventListener('loadedmetadata', sync, { signal: life.signal })
    sync()
    return () => {
      life.abort()
      clip.pause()
    }
  }, [source])
  return (
    <video
      ref={player}
      className="site-reference"
      aria-label="同步现场画面"
      muted
      playsInline
      src={asset('reference/street.mp4')}
    />
  )
}

function Transport({ clip }: { clip: Clip }) {
  const video = clip.video
  const [playing, playState] = useState(!video.paused)
  const [loop, setLoop] = useState(video.loop)
  const [muted, muteState] = useState(video.muted)
  const [volume, volumeState] = useState(video.volume)
  const [rate, speed] = useState(video.playbackRate)
  const [time, playhead] = useState(video.currentTime)
  const total = Number.isFinite(video.duration) ? video.duration : 0
  useEffect(() => {
    const abort = new AbortController()
    const sync = () => {
      playState(!video.paused)
      setLoop(video.loop)
      muteState(video.muted || !video.volume)
      volumeState(video.volume)
      speed(video.playbackRate)
      playhead(video.currentTime)
    }
    for (const e of [
      'play',
      'pause',
      'volumechange',
      'ratechange',
      'timeupdate',
      'seeking',
      'ended',
      'durationchange',
    ]) {
      video.addEventListener(e, sync, { signal: abort.signal })
    }
    let frame = 0
    let last = 0
    const update = (now: number) => {
      frame = 0
      if (video.paused) return
      if (!document.hidden && now - last > 31) {
        playhead(video.currentTime)
        last = now
      }
      frame = requestAnimationFrame(update)
    }
    const run = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    video.addEventListener('play', run, { signal: abort.signal })
    sync()
    run()
    return () => {
      cancelAnimationFrame(frame)
      abort.abort()
    }
  }, [video])
  return (
    <div className="transport">
      <IconButton
        name={playing ? '暂停' : '播放'}
        onClick={() => {
          if (video.paused) void video.play()
          else video.pause()
        }}
      >
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      </IconButton>
      <time>{seconds(time)}</time>
      <input
        aria-label="播放进度"
        className="scrub"
        type="range"
        step={0.001}
        min={0}
        max={total || 1}
        style={fill(time / (total || 1))}
        value={time}
        onChange={(e) => {
          video.currentTime = +e.target.value
          playhead(+e.target.value)
        }}
      />
      <time>{seconds(total)}</time>
      <IconButton
        name="循环播放"
        pressed={loop}
        onClick={() => {
          video.loop = !loop
          setLoop(!loop)
        }}
      >
        <Repeat2 />
      </IconButton>
      <div className="sound">
        <IconButton
          name={muted ? '打开声音' : '静音'}
          onClick={() => {
            if (!volume) video.volume = 0.8
            video.muted = !muted
          }}
        >
          {muted ? <VolumeX /> : <Volume2 />}
        </IconButton>
        <div className="volume">
          <input
            aria-label="音量"
            min={0}
            max={1}
            step={0.01}
            type="range"
            style={fill(muted ? 0 : volume)}
            value={muted ? 0 : volume}
            onChange={(e) => {
              video.volume = +e.target.value
              video.muted = video.volume === 0
            }}
          />
          <span>{Math.round(muted ? 0 : volume * 100)}%</span>
        </div>
      </div>
      <label className="select-wrap rate">
        <select
          aria-label="播放速度"
          value={rate}
          onChange={(e) => (video.playbackRate = +e.target.value)}
        >
          {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => (
            <option key={n} value={n}>
              {Number.isInteger(n) ? n.toFixed(1) : n}×
            </option>
          ))}
        </select>
        <ChevronDown />
      </label>
    </div>
  )
}

export function Video({
  arena,
  active,
  original,
  playback,
  quality,
  changeQuality,
  notify,
  matchFrame,
}: WorkspaceProps & { active: boolean; matchFrame?: { time: number } }) {
  const [compare, setCompare] = useState(false)
  const [clip, setClip] = useState<Clip | null>(null)
  const [loading, busy] = useState(true)
  const [mapping, setMap] = useState<Settings>(defaults)
  const [screenMap, screenSettings] = useState<Settings>({
    ...defaults,
    wrap: false,
    brightness: 100,
    glow: 35,
  })
  const [desktopCanvas] = useState(() => document.createElement('canvas'))
  const desktop = useDesktop(clip?.video ?? null)
  const { stop, active: sharing, videoRef, crop, stretch } = desktop
  const current = useRef<Clip | null>(null)
  const pending = useRef<Clip | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const thumb = useRef<HTMLCanvasElement>(null)
  const sourceView = useRef<HTMLCanvasElement>(null)
  const enabled = useRef(active)
  useLayoutEffect(() => {
    enabled.current = active
  }, [active])

  // Change sources only after a replacement has a decodable frame. A failed
  // local import never destroys the running show or the live window.
  const open = useCallback(
    (item: Show | File, still?: number) => {
      const local = item instanceof File
      if (
        local &&
        (!item.size ||
          !(item.type.startsWith('video/') || /\.(mp4|m4v|webm|mov|ogv|mkv)$/i.test(item.name)))
      ) {
        notify('请选取浏览器可解码的视频文件')
        return
      }
      const prev = pending.current
      pending.current = null
      release(prev)
      const video = document.createElement('video')
      const next: Clip = local
        ? { video, id: 'file', title: item.name, url: URL.createObjectURL(item) }
        : { video, id: item.id, title: item.title }
      pending.current = next
      busy(true)
      video.playsInline = true
      video.loop = current.current?.video.loop ?? true
      video.volume = current.current?.video.volume ?? 0.8
      video.muted = current.current?.video.muted ?? true
      video.preload = 'auto'
      const fail = () => {
        if (pending.current !== next) return
        pending.current = null
        release(next)
        busy(false)
        notify('无法解码这段视频。请尝试 H.264 MP4 或 WebM。')
      }
      video.addEventListener('error', fail, { once: true })
      const ready = () => {
        if (pending.current !== next) return
        setCompare(still !== undefined)
        pending.current = null
        if (enabled.current) stop()
        const old = current.current
        current.current = next
        setClip(next)
        if (!local)
          setMap({
            ...defaults,
            wrap: item.id !== 'Onsite',
            brightness: item.brightness,
            glow: item.glow,
          })
        else if (!old?.url) setMap((m) => ({ ...m, wrap: false }))
        busy(false)
        release(old)
        if (enabled.current && still === undefined) {
          void video.play().catch(() => {
            if (current.current === next && enabled.current) notify('点击播放开始预览')
          })
        }
      }
      video.addEventListener(
        'loadeddata',
        () => {
          if (pending.current !== next) return
          if (!video.videoWidth || !video.videoHeight) {
            fail()
            return
          }
          if (still !== undefined && still > 0) {
            video.addEventListener('seeked', ready, { once: true })
            video.currentTime = Math.min(still, video.duration - 1 / 60)
          } else ready()
        },
        { once: true },
      )
      video.src = local ? next.url! : asset('shows/' + item.id + '.mp4')
      video.load()
    },
    [notify, stop],
  )

  useEffect(() => {
    if (matchFrame) open(onsite, matchFrame.time)
  }, [matchFrame, open])
  useEffect(() => {
    if (active && !current.current && !pending.current) open(initial)
  }, [active, open])
  useEffect(
    () => () => {
      const p = pending.current,
        c = current.current
      pending.current = current.current = null
      release(p)
      release(c)
    },
    [],
  )
  useEffect(() => {
    if (!active) {
      current.current?.video.pause()
      stop()
      return
    }
    const drop = (e: Event) => open((e as CustomEvent<File>).detail)
    window.addEventListener('video-file', drop)
    return () => window.removeEventListener('video-file', drop)
  }, [active, open, stop])
  useEffect(() => {
    if (active && desktop.error) notify(desktop.error)
  }, [desktop.error, active, notify])

  useEffect(() => {
    if (!active) return
    arena.settings(sharing ? { ...screenMap, fit: stretch ? 'stretch' : 'cover' } : mapping)
  }, [active, arena, mapping, screenMap, sharing, stretch])

  useEffect(() => {
    if (!active) return
    const video = sharing ? videoRef.current : clip?.video
    if (!video || (sharing && !crop)) return
    const media = sharing ? desktopCanvas : video
    let handle = 0,
      raf = 0,
      stopped = false
    const update = () => {
      if (stopped || video.readyState < 2 || !video.videoWidth) return
      if (sharing && crop) {
        sampleDesktop(video, crop, desktopCanvas)
        arena.setLive(desktopCanvas)
      }
      const c = original ? sourceView.current : thumb.current
      if (!c || (sharing && !original)) return
      const w = sharing ? desktopCanvas.width : video.videoWidth
      const h = sharing ? desktopCanvas.height : video.videoHeight
      const width = Math.min(w, original ? 3840 : 720)
      const height = Math.max(1, Math.round((width * h) / w))
      if (c.width !== width || c.height !== height) {
        c.width = width
        c.height = height
      }
      c.getContext('2d', { alpha: false })!.drawImage(media, 0, 0, width, height)
      if (original && !sharing && thumb.current) {
        const t = thumb.current
        if (t.width !== 720 || t.height !== Math.round((720 * h) / w)) {
          t.width = 720
          t.height = Math.max(1, Math.round((720 * h) / w))
        }
        t.getContext('2d', { alpha: false })!.drawImage(c, 0, 0, t.width, t.height)
      }
    }
    update()
    if (!sharing) arena.setLive(video)
    const changed = () => {
      update()
      arena.setLive(media)
    }
    const loop = () => {
      update()
      if (!stopped) handle = video.requestVideoFrameCallback(loop)
    }
    if (typeof video.requestVideoFrameCallback === 'function') {
      handle = video.requestVideoFrameCallback(loop)
    } else {
      const tick = () => {
        if (!video.paused) update()
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }
    video.addEventListener('seeked', changed)
    video.addEventListener('loadeddata', changed)
    const api = {
      toggle: () => {
        if (sharing) return
        if (video.paused) void video.play().catch(() => notify('播放失败，请重新选择视频'))
        else video.pause()
      },
      capture: () => (original && sourceView.current ? asPNG(sourceView.current) : arena.capture()),
    }
    playback.current = api
    return () => {
      stopped = true
      video.removeEventListener('seeked', changed)
      video.removeEventListener('loadeddata', changed)
      if (handle) video.cancelVideoFrameCallback(handle)
      cancelAnimationFrame(raf)
      if (playback.current === api) playback.current = null
    }
  }, [active, sharing, crop, videoRef, clip, desktopCanvas, arena, original, playback, notify])
  const browse = () => file.current?.click()
  return (
    <>
      {active && original && (
        <div className="original">
          <canvas ref={sourceView} aria-label="视频原画" />
        </div>
      )}
      <aside className="inspector" hidden={!active} aria-label="视频参数">
        <section className="control-group media-group">
          <div className="group-title">
            <h2>视频源</h2>
            {clip?.id === onsite.id && !sharing && (
              <button
                className="compare-source"
                aria-pressed={compare}
                onClick={() => setCompare((v) => !v)}
              >
                实拍对照
              </button>
            )}
            <IconButton name="上传视频" onClick={browse}>
              <Upload />
            </IconButton>
          </div>
          <input
            type="file"
            hidden
            ref={file}
            aria-label="本地视频文件"
            accept="video/*,.m4v,.mov"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) open(f)
              e.target.value = ''
            }}
          />
          <div hidden={sharing} className="video-preview" data-loading={loading}>
            <canvas ref={thumb} aria-label="视频源预览" width="720" height="283" />
            {active && !sharing && compare && clip?.id === onsite.id && (
              <SiteReference source={clip.video} />
            )}
            {loading ? <LoaderCircle className="spin" /> : null}
          </div>
          <DesktopSource desktop={desktop} />
          {!sharing && (
            <label className="select-wrap clip">
              <select
                aria-label="视频片库"
                value={clip?.id ?? initial.id}
                title={clip?.title}
                onChange={(e) => {
                  const item = shows.find((s) => s.id === e.target.value)
                  if (item) open(item)
                }}
              >
                {clip?.url && <option value="file">{clip.title}</option>}
                {shows.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
          )}
          <div className="split-actions">
            <button onClick={browse}>
              <Upload />
              导入视频
            </button>
            <button onClick={() => void desktop.start()} disabled={desktop.choosing}>
              <Monitor />
              {desktop.choosing ? '等待选择' : sharing ? '更换窗口' : '桌面捕获'}
            </button>
          </div>
        </section>
        <Mapping
          map={sharing ? screenMap : mapping}
          change={sharing ? screenSettings : setMap}
          fit={!sharing && !!clip?.url}
        />
        <section className="control-group quality">
          <Choose
            title="画质"
            items={['低', '中', '高']}
            value={quality}
            change={(v) => changeQuality(v as Quality)}
          />
        </section>
      </aside>
      {active && (
        <footer className="player">
          {sharing ? (
            <div className="live-row">
              <span>
                <i />
                实时取景　2038 × 800
              </span>
              <button onClick={stop}>
                <CircleStop />
                停止捕获
              </button>
            </div>
          ) : clip ? (
            <Transport clip={clip} />
          ) : (
            <span className="loading">
              {loading ? '正在读取视频…' : <button onClick={browse}>导入视频</button>}
            </span>
          )}
        </footer>
      )}
    </>
  )
}
