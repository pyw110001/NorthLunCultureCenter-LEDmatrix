import { useLayoutEffect } from 'react'
import { Camera, LoaderCircle, Mouse, Pause, Play, RefreshCcw, RotateCcw } from 'lucide-react'
import { asset } from '../asset'
import { effectNames, useParticles, type Kind } from '../interactive/useParticles'
import { ParameterPanel } from '../interactive/ParameterPanel'
import type { Quality } from '../scene/arena'
import { Choose, IconButton, Mapping } from './Controls'
import { asPNG, type WorkspaceProps } from './shared'

const hints: Record<Kind, string> = {
  fluid: '左键吸引　右键推散',
  chroma: '左键吸引　右键爆散',
  field: '移动扰动　按住吸引',
  'micro-slats': '移动留下光迹　点击激起浪花',
  'line-spiral': '移动牵引光线　点击释放光波',
  'glow-cursor': '移动绘光　点击绽放',
}

export function Studio({
  arena,
  active,
  rotate,
  original,
  quality,
  changeQuality,
  playback,
  snapshot,
}: WorkspaceProps & { rotate: boolean; active: boolean }) {
  const m = useParticles(arena, original, rotate, active)
  useLayoutEffect(() => {
    if (!active) return
    const api = {
      toggle: m.toggle,
      capture: () => (original ? asPNG(m.screen.current!) : arena.capture()),
    }
    playback.current = api
    return () => {
      if (playback.current === api) playback.current = null
    }
  }, [active, m.toggle, m.screen, original, arena, playback])
  if (!active) return null
  const hint = m.kind === 'field' && m.state.preset === 'classic' ? '拖动调节聚散与动静' : hints[m.kind]
  return (
    <>
      <div className="original" hidden={!original}>
        <canvas ref={m.screen} width={m.width} height={m.height} aria-label="互动原画" />
      </div>
      {(original || !rotate) && (
        <div className="guide">
          <Mouse />
          {hint}
        </div>
      )}
      {m.error ? (
        <div role="alert" className="status-error">
          {m.error}
          <button onClick={m.retry}>重试</button>
        </div>
      ) : null}
      <aside className="inspector studio-panel" aria-label="互动参数">
        <section className="control-group media-group">
          <div className="group-title">
            <h2>互动效果</h2>
            <button className="reset" onClick={m.reset}>
              <RotateCcw />
              重置
            </button>
          </div>
          <div className="video-preview interactive-thumb">
            <canvas ref={m.thumb} width="576" height="288" aria-label="互动原画小窗" />
            {m.loading && <LoaderCircle className="spin" />}
          </div>
          <div className="effects">
            {(Object.keys(effectNames) as Kind[]).map((id) => (
              <button
                key={id}
                aria-pressed={m.kind === id}
                onClick={() => {
                  if (id === m.kind) {
                    m.reset()
                    return
                  }
                  m.choose(id)
                }}
              >
                <img src={asset('effects/' + id + '-thumb.webp')} alt="" />
                <span>{effectNames[id]}</span>
              </button>
            ))}
          </div>
          {m.compatible && <p className="hint">WebGPU 不可用，流光粒子正在使用 2D 兼容模式</p>}
        </section>
        <ParameterPanel model={m} />
        <Mapping fold map={m.mapping} change={m.setMap} />
        <section className="control-group quality">
          <Choose
            title="画质"
            items={['低', '中', '高']}
            value={quality}
            change={(v) => changeQuality(v as Quality)}
          />
        </section>
      </aside>
      <footer className="player studio-player">
        <IconButton name={m.paused ? '播放' : '暂停'} onClick={m.toggle}>
          {m.paused ? <Play fill="currentColor" /> : <Pause fill="currentColor" />}
        </IconButton>
        <IconButton name="重新演示" onClick={m.reset}>
          <RefreshCcw />
        </IconButton>
        <IconButton name="保存 PNG" onClick={snapshot} disabled={m.loading}>
          <Camera />
        </IconButton>
      </footer>
    </>
  )
}
