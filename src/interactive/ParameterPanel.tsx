import { useRef, type PointerEvent } from 'react'
import { AudioLines, ImagePlus, Pause, Play, X } from 'lucide-react'
import { Choose, fill, Fold, Slider, Toggle } from '../ui/Controls'
import { FLUID_PALETTE_INFO, type FluidCustomColors } from './fluid/fluidPalettes'
import { projectControl } from './particles/session'
import { effectNames as names, type useParticles } from './useParticles'
import { CursorControls, SlatControls, SpiralControls } from './react-bits/SceneControls'

const presets = { drift: '漂流', vortex: '旋涡', aurora: '极光', orbit: '星轨', classic: '原始' }
const modes = ['标准', '流体', '轨道', '实验']
const time = (value: number) =>
  Math.floor(value / 60) + ':' + String(Math.floor(value % 60)).padStart(2, '0')
type Model = ReturnType<typeof useParticles>
export function ParameterPanel({ model: m }: { model: Model }) {
  const { fluid, setFluid, chroma, setChroma, state, field, track, audio, sound, setSound } = m
  const image = useRef<HTMLInputElement>(null),
    music = useRef<HTMLInputElement>(null)
  const pad = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const rect = event.currentTarget.getBoundingClientRect()
    field.update({
      control: projectControl(
        ((event.clientX - rect.left) / rect.width - 0.5) * 2.35,
        (0.5 - (event.clientY - rect.top) / rect.height) * 2.35,
      ),
    })
  }
  return (
    <div className="parameter-page" key={m.kind}>
      <div className="panelTitle">{names[m.kind]}</div>
      {m.kind === 'fluid' && (
        <>
          <Fold name="色彩设置">
            <div className="fluid-tones">
              {FLUID_PALETTE_INFO.map((p) => (
                <button
                  key={p.id}
                  aria-pressed={fluid.palette === p.id}
                  onClick={() => setFluid({ ...fluid, palette: p.id })}
                >
                  <i style={{ background: p.primaryColor }} />
                  {p.nameZh}
                </button>
              ))}
            </div>
            <div className="tone-custom">
              <button
                aria-pressed={fluid.palette === 'custom'}
                onClick={() => setFluid({ ...fluid, palette: 'custom' })}
              >
                {'自定义双色'}
              </button>
              {fluid.customColors.map((c, i) => (
                <input
                  key={i}
                  type="color"
                  aria-label={i ? '辅色' : '主色'}
                  value={c}
                  onChange={(e) => {
                    const customColors: FluidCustomColors = [...fluid.customColors]
                    customColors[i] = e.target.value
                    setFluid({ ...fluid, palette: 'custom', customColors })
                  }}
                />
              ))}
            </div>
          </Fold>
          <Fold name="粒子参数">
            <Slider
              title="粒子数量"
              min={500}
              max={10000}
              step={500}
              value={fluid.particleCount}
              change={(particleCount) => setFluid({ ...fluid, particleCount })}
            />
            <Slider
              title="重力"
              min={-20}
              max={20}
              step={0.1}
              value={fluid.gravity}
              change={(gravity) => setFluid({ ...fluid, gravity })}
            />
            <Slider
              title="黏度"
              min={0}
              max={3}
              step={0.01}
              value={fluid.viscosityStrength}
              change={(viscosityStrength) => setFluid({ ...fluid, viscosityStrength })}
            />
            <Slider
              title="粒径"
              min={1}
              max={12}
              step={0.1}
              value={fluid.particleRadius}
              change={(particleRadius) => setFluid({ ...fluid, particleRadius })}
            />
          </Fold>
        </>
      )}
      {m.kind === 'chroma' && (
        <>
          <Fold name="图像取色">
            <button className="wide file-choice" onClick={() => image.current?.click()}>
              <ImagePlus />
              <span>{m.image?.name || '上传图片'}</span>
            </button>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              ref={image}
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void m.input(f)
                e.target.value = ''
              }}
            />
            <div className="chroma-colors">
              {m.image?.data.palette.map((c) => (
                <i key={c} style={{ background: c }} title={c} />
              ))}
            </div>
            <Choose
              title="视觉模式"
              items={modes}
              value={modes[chroma.mode]}
              change={(name) => setChroma({ ...chroma, mode: modes.indexOf(name) })}
            />
            <Slider
              title="密度"
              min={0.18}
              value={chroma.density}
              change={(density) => setChroma({ ...chroma, density })}
            />
            <Slider
              title="图像流动"
              value={chroma.motion}
              change={(motion) => setChroma({ ...chroma, motion })}
            />
            <Slider
              title="扩散"
              value={chroma.dispersion}
              change={(dispersion) => setChroma({ ...chroma, dispersion })}
            />
            <Slider
              title="粒径"
              min={0.5}
              max={2.4}
              value={chroma.size}
              change={(size) => setChroma({ ...chroma, size })}
            />
          </Fold>
          <Fold name="音频响应">
            <button className="wide file-choice" onClick={() => music.current?.click()}>
              <AudioLines />
              <span>{track.name || '选择音频文件'}</span>
            </button>
            <input
              type="file"
              accept="audio/*"
              hidden
              ref={music}
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void m.input(f)
                e.target.value = ''
              }}
            />
            {track.mode === 'file' && (
              <div className="sound-track">
                <button aria-label={track.playing ? '暂停音频' : '播放音频'} onClick={m.toggleSound}>
                  {track.playing ? <Pause /> : <Play />}
                </button>
                <input
                  type="range"
                  aria-label={'音频进度'}
                  min={0}
                  max={track.duration || 1}
                  style={fill(track.currentTime / (track.duration || 1))}
                  value={track.currentTime}
                  step={0.01}
                  onChange={(e) => audio.seek(+e.target.value)}
                />
                <time>{time(track.currentTime)}</time>
                <button aria-label={'移除音频'} onClick={m.removeTrack}>
                  <X />
                </button>
              </div>
            )}
            <Slider
              title="灵敏度"
              value={sound.sensitivity}
              change={(sensitivity) => setSound({ ...sound, sensitivity })}
            />
            <Slider
              title="平滑"
              value={sound.smoothing}
              change={(smoothing) => setSound({ ...sound, smoothing })}
            />
          </Fold>
        </>
      )}
      {m.kind === 'field' && (
        <>
          <div className="seg field-presets">
            {(Object.keys(presets) as (keyof typeof presets)[]).map((id) => (
              <button key={id} aria-pressed={state.preset === id} onClick={() => field.selectPreset(id)}>
                {presets[id]}
              </button>
            ))}
          </div>
          <div className="theme-line">
            <span>主题</span>
            <div className="seg">
              <button
                aria-pressed={state.theme === 'dark'}
                onClick={() => field.update({ theme: 'dark' })}
              >
                深色
              </button>
              <button
                aria-pressed={state.theme === 'light'}
                onClick={() => field.update({ theme: 'light' })}
              >
                浅色
              </button>
            </div>
            <span>单色</span>
            <Toggle
              name="单色"
              value={state.monochrome}
              onChange={(monochrome) => field.update({ monochrome })}
            />
          </div>
          {state.preset !== 'classic' && (
            <>
              <Slider
                title="交互速度"
                min={0.1}
                max={1.5}
                step={0.05}
                value={state.interactionSpeed}
                change={(interactionSpeed) => field.update({ interactionSpeed })}
              />
              <div className="control">
                <span>渲染引擎</span>
                <div className="seg">
                  <button
                    aria-pressed={state.backend === 'canvas2d'}
                    onClick={() => field.selectBackend('canvas2d')}
                  >
                    2D
                  </button>
                  <button
                    aria-pressed={state.backend === 'webgpu'}
                    onClick={() => field.selectBackend('webgpu')}
                  >
                    WebGPU
                  </button>
                </div>
              </div>
              {state.error && (
                <p role="status" className="hint">
                  WebGPU 不可用，已切换至 2D
                </p>
              )}
            </>
          )}
          <Fold
            name="交互圆盘"
            closed={state.preset !== 'classic'}
            key={state.preset === 'classic' ? 'manual' : 'flow'}
          >
            <div className="pad-wrap">
              <span>{'混沌'}</span>
              <span>{'吸引'}</span>
              <span>{'排斥'}</span>
              <span>{'平静'}</span>
              <div
                className="field-pad"
                tabIndex={0}
                role="slider"
                aria-label={'交互圆盘'}
                aria-valuemin={-100}
                aria-valuemax={100}
                aria-valuenow={Math.round(state.control.x * 100)}
                aria-valuetext={
                  Math.round(state.control.x * 100) + '%, ' + Math.round(state.control.y * 100) + '%'
                }
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  pad(e)
                }}
                onPointerMove={pad}
                onDoubleClick={() => field.update({ control: { x: 0, y: 0 } })}
                onKeyDown={(e) => {
                  if (!['ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'Home'].includes(e.key)) return
                  e.preventDefault()
                  const { x, y } = state.control,
                    step = e.shiftKey ? 0.15 : 0.05
                  field.update({
                    control:
                      e.key === 'Home'
                        ? { x: 0, y: 0 }
                        : projectControl(
                            x + step * (+(e.key === 'ArrowRight') - +(e.key === 'ArrowLeft')),
                            y + step * (+(e.key === 'ArrowUp') - +(e.key === 'ArrowDown')),
                          ),
                  })
                }}
              >
                <i
                  style={{ left: 50 + state.control.x * 42 + '%', top: 50 - state.control.y * 42 + '%' }}
                />
              </div>
            </div>
          </Fold>
        </>
      )}
      {m.kind === 'micro-slats' && <SlatControls value={m.slats} change={m.setSlats} />}
      {m.kind === 'line-spiral' && <SpiralControls value={m.spiral} change={m.setSpiral} />}
      {m.kind === 'glow-cursor' && <CursorControls value={m.cursor} change={m.setCursor} />}
    </div>
  )
}
