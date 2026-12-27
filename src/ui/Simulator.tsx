import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
} from 'react'
import {
  Box,
  Camera,
  ChevronDown,
  Download,
  Image as Picture,
  Layers3,
  LoaderCircle,
  Maximize,
  Minimize,
  Scan,
  MonitorPlay,
  MoonStar,
  Mouse,
  Orbit,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Sunset,
  Upload,
} from 'lucide-react'
import { Arena, type Quality } from '../scene/arena'
import { cameras, type View } from '../scene/cameras'
import { downloadBlob } from '../lib/renderer'
import { IconButton, Toggle } from './Controls'
import { Reference } from './Reference'
import { Video } from './Video'
import type { Playback, WorkspaceProps } from './shared'

const Studio = lazy(() => import('./Studio').then((m) => ({ default: m.Studio })))
const narrow = matchMedia('(max-width: 820px), (max-width: 1000px) and (max-height: 500px)')
const params = new URLSearchParams(location.search)
const requested = params.get('view') as View | null

export default function Simulator() {
  const [arena, setArena] = useState<Arena>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [problem, issue] = useState('')
  const [mode, changeMode] = useState<'video' | 'studio'>(params.has('interactive') ? 'studio' : 'video')
  const [openedStudio, setOpenedStudio] = useState(mode === 'studio')
  const [original, setOriginal] = useState(false)
  const [mask, showMask] = useState(false)
  const matte = useRef<HTMLCanvasElement>(null)
  const [rotate, setRotate] = useState(false)
  const [compact, setCompact] = useState(narrow.matches)
  const [panel, setPanel] = useState(!narrow.matches)
  const [clean, present] = useState(false)
  const [full, setFull] = useState(false)
  const [guide, setGuide] = useState(true)
  const [ref, reference] = useState(false)
  const [matchFrame, match] = useState<{ time: number }>()
  const [spin, setSpin] = useState(false)
  const [site, setSite] = useState({ night: params.has('night'), trees: true, blocks: true })
  const [layers, showLayers] = useState(false)
  const environment = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>(
    requested && Object.hasOwn(cameras, requested) ? requested : 'free',
  )
  const [quality, changeQuality] = useState<Quality>(narrow.matches ? '中' : '高')
  const [drag, dragging] = useState(false)
  const [notice, say] = useState('')
  const toast = useRef(0)
  const playback = useRef<Playback | null>(null)
  const studio = mode === 'studio'
  const notify = useCallback((text: string) => {
    say(text)
    clearTimeout(toast.current)
    toast.current = window.setTimeout(() => say(''), 3800)
  }, [])
  useEffect(() => {
    let instance: Arena | undefined
    let active = true
    const failed = (reason: unknown) => {
      if (!active) return
      console.error(reason)
      issue('无法载入 3D 场景，请检查 WebGL 2 和浏览器硬件加速。')
    }
    try {
      const current = (instance = new Arena(
        canvas.current!,
        () => {
          setView('free')
          setSpin(false)
        },
        issue,
      ))
      if (requested && Object.hasOwn(cameras, requested)) current.setView(requested)
      void current
        .init()
        .then(() => {
          if (active) setArena(current)
        })
        .catch(failed)
    } catch (e) {
      failed(e)
    }
    const resized = () => {
      setCompact(narrow.matches)
      setPanel(!narrow.matches)
    }
    const fullscreen = () => {
      const value = !!document.fullscreenElement
      setFull(value)
      present(value)
    }
    document.addEventListener('fullscreenchange', fullscreen)
    narrow.addEventListener('change', resized)
    return () => {
      active = false
      instance?.dispose()
      clearTimeout(toast.current)
      document.removeEventListener('fullscreenchange', fullscreen)
      narrow.removeEventListener('change', resized)
    }
  }, [])
  useLayoutEffect(() => {
    arena?.show(!original)
  }, [arena, original])
  useEffect(() => {
    if (original && mask && !clean && matte.current) arena?.setGuide(matte.current)
    return () => arena?.setGuide()
  }, [arena, mask, original, clean])
  const exportMask = async () => {
    const blob = await arena?.guidePNG()?.catch(() => null)
    if (!blob) {
      notify('等待原画载入后再试')
      return
    }
    downloadBlob(blob, '北仑文化中心-映射范围-' + Date.now() + '.png')
    notify('已保存透明 PNG 模板，白色为映射范围')
  }
  useEffect(() => arena?.setQuality(quality), [quality, arena])
  useEffect(() => arena?.environment(site), [site, arena])
  useEffect(() => {
    if (!layers) return
    if (clean || original) {
      showLayers(false)
      return
    }
    const close = (e: Event) => {
      if (!environment.current?.contains(e.target as Node)) showLayers(false)
    }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('focusin', close)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('focusin', close)
    }
  }, [layers, original, clean])
  useEffect(() => arena?.spin(spin), [arena, spin, rotate, studio])
  useEffect(() => {
    if (!clean) return
    let id = 0
    const move = () => {
      setGuide(true)
      window.clearTimeout(id)
      id = window.setTimeout(() => setGuide(false), 1700)
    }
    move()
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerdown', move)
    return () => {
      window.clearTimeout(id)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', move)
    }
  }, [clean])

  const snapshot = async () => {
    try {
      const blob = await (playback.current?.capture() ?? arena?.capture())
      if (!blob) return
      const filename = [
        '北仑文化中心',
        studio ? '互动' : '视频',
        original ? '原画' : cameras[view].title,
        Date.now(),
      ].join('-')
      downloadBlob(blob, filename + '.png')
      notify('已保存 PNG 截图')
    } catch {
      notify('截图失败，请稍后重试')
    }
  }
  const screen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (document.documentElement.requestFullscreen)
        await document.documentElement.requestFullscreen()
      else present(!clean)
    } catch {
      present(!clean)
    }
  }
  const reset = () => {
    setSpin(false)
    if (arena) setView(arena.restore())
  }
  const angle = (key: View) => {
    setView(key)
    setSpin(false)
    arena?.setView(key)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || ref) return
      if (e.key === 'Escape') {
        if (layers) showLayers(false)
        else if (clean) present(false)
        else if (compact && panel) setPanel(false)
        else if (original) setOriginal(false)
        return
      }
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target instanceof Element &&
          e.target.closest('input,select,textarea,[contenteditable],[role=slider]'))
      )
        return
      if (
        e.code === 'Space' &&
        !(e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible'))
      ) {
        e.preventDefault()
        playback.current?.toggle()
      }
      if (e.code === 'KeyH') present((v) => !v)
      if (e.code === 'KeyF') void screen()
      if (e.code === 'KeyR') reset()
      if (e.code === 'KeyN') setSite((s) => ({ ...s, night: !s.night }))
      if (e.code === 'KeyC' && studio) setRotate((v) => !v)
      if (e.code === 'KeyP') setPanel((v) => !v)
      if (e.code.startsWith('Digit')) {
        const entry = Object.keys(cameras)[+e.code.slice(-1) - 1] as View
        if (entry) angle(entry)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const drop = (e: DragEvent) => {
    e.preventDefault()
    dragging(false)
    const f = e.dataTransfer.files[0]
    if (!f || !arena) return
    if (studio && f.type.startsWith('video/')) {
      notify('请在 VIDEO MAPPING 中导入视频')
      return
    }
    window.dispatchEvent(new CustomEvent(studio ? 'particle-file' : 'video-file', { detail: f }))
  }
  const selectMode = (next: 'video' | 'studio') => {
    if (mode === next && compact) {
      setPanel(!panel)
      return
    }
    if (next === 'studio') setOpenedStudio(true)
    changeMode(next)
    setOriginal(false)
    setSpin(false)
    setRotate(false)
    if (compact) setPanel(true)
  }
  const shared: WorkspaceProps | undefined = arena
    ? {
        arena,
        original,
        playback,
        quality,
        changeQuality,
        notify,
        snapshot,
      }
    : undefined

  return (
    <main
      className="matrix"
      data-mode={mode}
      data-panel={panel}
      data-clean={clean}
      onDragOver={(e) => {
        e.preventDefault()
        dragging(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) dragging(false)
      }}
      onDrop={drop}
    >
      <header className="mast">
        <div className="identity">
          <svg className="emblem" viewBox="0 0 42 30" fill="none" aria-hidden>
            <path
              d="M2 26L10 10M12 24L21 6M22 24L31 5M32 21L40 4"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="4"
            />
          </svg>
          <h1>北仑文化中心</h1>
          <span>LED MATRIX</span>
        </div>
        <nav aria-label="工作模式">
          <button aria-pressed={!studio} onClick={() => selectMode('video')}>
            <MonitorPlay />
            VIDEO MAPPING
          </button>
          <button aria-pressed={studio} onClick={() => selectMode('studio')}>
            <Layers3 />
            互动 STUDIO
          </button>
        </nav>
        <div className="actions">
          <IconButton name="项目对照与模型下载" onClick={() => reference(true)}>
            <Picture />
          </IconButton>
          <IconButton name="截图" onClick={snapshot} disabled={!arena}>
            <Camera />
          </IconButton>
          <IconButton name={panel ? '收起参数 (P)' : '展开参数 (P)'} onClick={() => setPanel((p) => !p)}>
            {panel ? <PanelRightClose /> : <PanelRightOpen />}
          </IconButton>
          <IconButton name={full ? '退出全屏 (F)' : '全屏演示 (F) · 隐藏界面 (H)'} onClick={screen}>
            {full ? <Minimize /> : <Maximize />}
          </IconButton>
        </div>
      </header>
      <div className="stage">
        <canvas
          ref={canvas}
          aria-label="北仑文化中心三维预览"
          tabIndex={0}
          data-input={studio && !rotate ? 'effect' : 'orbit'}
          onDoubleClick={() => {
            if (!studio || rotate) reset()
          }}
          onContextMenu={(e) => e.preventDefault()}
        />
        {!arena && !problem && (
          <div className="loading">
            <LoaderCircle className="spin" />
            正在载入三维模型
          </div>
        )}
      </div>
      {problem ? (
        <div className="status-error">
          {problem}
          <a href="?photo">打开二维照片工作台</a>
          <button onClick={() => location.reload()}>重试</button>
        </div>
      ) : null}
      {original && mask && !clean && (
        <canvas className="coverage" aria-label="映射范围蒙版" ref={matte} />
      )}
      <div className="toolbar">
        <div className="view-mode hud" role="group" aria-label="查看内容">
          <button aria-pressed={!original} onClick={() => setOriginal(false)}>
            <Box />
            3D 场景
          </button>
          <button aria-pressed={original} onClick={() => setOriginal(true)}>
            <Picture />
            原画
          </button>
        </div>
        {original && (
          <div className="view-tools mask-tools">
            <button className="hud" aria-pressed={mask} onClick={() => showMask(!mask)}>
              <Scan />
              映射范围
            </button>
            <IconButton className="hud" name="下载映射范围 PNG 模板" onClick={exportMask}>
              <Download />
            </IconButton>
          </div>
        )}
        {!original && (
          <div className="view-tools">
            {studio && (
              <div className="hud input-mode" role="group" aria-label="鼠标模式">
                <button
                  aria-pressed={!rotate}
                  onClick={() => {
                    setRotate(false)
                    setSpin(false)
                  }}
                >
                  交互
                </button>
                <button aria-pressed={rotate} onClick={() => setRotate(true)}>
                  旋转
                </button>
              </div>
            )}
            <label className="hud select-wrap camera">
              <select aria-label="机位" value={view} onChange={(e) => angle(e.target.value as View)}>
                {(Object.keys(cameras) as View[]).map((key) => (
                  <option key={key} value={key}>
                    {cameras[key].title}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
            <div className="environment" ref={environment}>
              <button
                className="icon hud"
                aria-label="环境设置"
                title="环境设置 · 切换夜景 (N)"
                aria-expanded={layers}
                onClick={() => showLayers(!layers)}
              >
                {site.night ? <MoonStar /> : <Sunset />}
              </button>
              {layers && (
                <div className="environment-options" role="group" aria-label="环境设置选项">
                  <div className="seg">
                    <button aria-pressed={!site.night} onClick={() => setSite({ ...site, night: false })}>
                      暮色
                    </button>
                    <button aria-pressed={site.night} onClick={() => setSite({ ...site, night: true })}>
                      深夜
                    </button>
                  </div>
                  <div className="control">
                    <span>树木</span>
                    <Toggle
                      name="树木"
                      value={site.trees}
                      onChange={(trees) => setSite({ ...site, trees })}
                    />
                  </div>
                  <div className="control">
                    <span>周边建筑</span>
                    <Toggle
                      name="周边建筑"
                      value={site.blocks}
                      onChange={(blocks) => setSite({ ...site, blocks })}
                    />
                  </div>
                </div>
              )}
            </div>
            <IconButton
              className="hud"
              name="自动环视"
              pressed={spin}
              onClick={() => {
                if (studio) setRotate(true)
                setSpin(!spin)
                setView('free')
              }}
            >
              <Orbit />
            </IconButton>
            <IconButton className="hud" name="恢复机位 (R)" onClick={reset}>
              <RotateCcw />
            </IconButton>
          </div>
        )}
      </div>
      {!original && (!studio || rotate) && (
        <div className="guide">
          <Mouse />
          <span>左键旋转　右键平移　滚轮缩放</span>
          <span>单指旋转　双指平移或缩放</span>
        </div>
      )}
      {shared && (
        <>
          <Video {...shared} active={!studio} matchFrame={matchFrame} />
          {openedStudio && (
            <Suspense
              fallback={
                studio ? (
                  <div className="loading">
                    <LoaderCircle className="spin" />
                    正在载入互动效果
                  </div>
                ) : null
              }
            >
              <Studio {...shared} active={studio} rotate={rotate} />
            </Suspense>
          )}
        </>
      )}
      {panel && compact && !clean && (
        <button className="scrim" aria-label="关闭参数" onClick={() => setPanel(false)} />
      )}
      {clean && (
        <IconButton
          className={'leave hud ' + (guide ? 'visible' : '')}
          name="退出演示"
          onClick={() => {
            if (full) void screen()
            else present(false)
          }}
        >
          <Minimize />
        </IconButton>
      )}
      {drag && (
        <div className="drop">
          <Upload />
          {studio ? '拖入图片或音频' : '拖入视频'}
        </div>
      )}
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
      {ref && (
        <Reference
          close={() => reference(false)}
          compare={(time) => {
            reference(false)
            changeMode('video')
            setOriginal(false)
            setPanel(!compact)
            setSite((s) => ({ ...s, night: true }))
            angle('street')
            match({ time })
          }}
        />
      )}
    </main>
  )
}
