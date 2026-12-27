import { useId, type CSSProperties, type ReactNode } from 'react'
import { ChevronDown, RotateCcw } from 'lucide-react'
import { defaults, type Settings } from '../scene/arena'

export function IconButton({
  name,
  children,
  onClick,
  pressed,
  disabled,
  className = '',
}: {
  name: string
  children: ReactNode
  onClick: () => void
  pressed?: boolean
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      className={'icon ' + className}
      aria-label={name}
      title={name}
      aria-pressed={pressed}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  )
}

export function Toggle({
  name,
  value,
  onChange,
}: {
  name: string
  value: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <button
      type="button"
      className="switch"
      role="switch"
      aria-checked={value}
      aria-label={name}
      onClick={() => onChange(!value)}
    >
      <span />
    </button>
  )
}

export function Slider({
  title,
  value,
  min = 0,
  max = 1,
  step = 0.01,
  suffix = '',
  change,
  disabled = false,
}: {
  title: string
  value: number
  min?: number
  max?: number
  step?: number
  suffix?: string
  change: (n: number) => void
  disabled?: boolean
}) {
  const id = useId()
  const readable = Number(value.toFixed(2)) + suffix
  return (
    <div className="slider" data-disabled={disabled}>
      <div>
        <label htmlFor={id}>{title}</label>
        <output htmlFor={id}>{readable}</output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={readable}
        style={fill((value - min) / (max - min))}
        onChange={(e) => change(+e.target.value)}
      />
    </div>
  )
}

export const fill = (ratio: number) =>
  ({ '--fill': Math.max(0, Math.min(ratio, 1)) * 100 + '%' }) as CSSProperties

export function Choose({
  title,
  items,
  value,
  change,
}: {
  title: string
  items: string[]
  value: string
  change: (s: string) => void
}) {
  return (
    <label className="control">
      <span>{title}</span>
      <span className="select-wrap">
        <select aria-label={title} value={value} onChange={(e) => change(e.target.value)}>
          {items.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <ChevronDown />
      </span>
    </label>
  )
}

export function Color({
  name,
  value,
  change,
}: {
  name: string
  value: string
  change: (s: string) => void
}) {
  return (
    <label className="control">
      <span>{name}</span>
      <span className="color-value">
        <code>{value.toUpperCase()}</code>
        <input aria-label={name} type="color" value={value} onChange={(e) => change(e.target.value)} />
      </span>
    </label>
  )
}

export function Fold({
  name,
  closed = false,
  children,
}: {
  name: string
  closed?: boolean
  children: ReactNode
}) {
  return (
    <details className="fold" open={!closed}>
      <summary>
        {name}
        <ChevronDown />
      </summary>
      <div className="fold-inner">{children}</div>
    </details>
  )
}

function Group({
  header,
  extra,
  children,
  fold,
}: {
  header: string
  extra: ReactNode
  children: ReactNode
  fold: boolean
}) {
  return fold ? (
    <Fold name={header} closed>
      <div className="sub-controls">
        <span>{header === '映射' ? '重置位置' : '开启灯带'}</span>
        {extra}
      </div>
      {children}
    </Fold>
  ) : (
    <section className="control-group">
      <div className="group-title">
        <h2>{header}</h2>
        {extra}
      </div>
      {children}
    </section>
  )
}

export function Mapping({
  map,
  change,
  fold = false,
  fit = false,
}: {
  map: Settings
  change: (s: Settings) => void
  fold?: boolean
  fit?: boolean
}) {
  return (
    <>
      <Group
        header="映射"
        fold={fold}
        extra={
          <IconButton
            name="重置映射"
            onClick={() => change({ ...map, scale: defaults.scale, x: 0, y: 0, fit: 'stretch' })}
          >
            <RotateCcw />
          </IconButton>
        }
      >
        <div className="seg" role="group" aria-label="映射方式">
          {[true, false].map((wrap) => (
            <button
              key={String(wrap)}
              aria-pressed={map.wrap === wrap}
              onClick={() => change({ ...map, wrap })}
            >
              {wrap ? '环绕展开' : '正面投影'}
            </button>
          ))}
        </div>
        {fit && (
          <Choose
            title="画面适配"
            items={['铺满格栅', '等比覆盖', '完整显示']}
            value={{ stretch: '铺满格栅', cover: '等比覆盖', contain: '完整显示' }[map.fit]}
            change={(s) =>
              change({
                ...map,
                fit: s === '完整显示' ? 'contain' : s === '等比覆盖' ? 'cover' : 'stretch',
              })
            }
          />
        )}
        {(
          [
            ['scale', '缩放', 25, 300],
            ['x', '水平偏移', -100, 100],
            ['y', '垂直偏移', -100, 100],
          ] as const
        ).map(([key, title, min, max]) => (
          <Slider
            key={key}
            title={title}
            value={map[key]}
            min={min}
            max={max}
            step={1}
            suffix="%"
            change={(n) => change({ ...map, [key]: n })}
          />
        ))}
      </Group>
      <Group
        header="灯光"
        fold={fold}
        extra={
          <Toggle name="灯带开关" value={map.lights} onChange={(lights) => change({ ...map, lights })} />
        }
      >
        <Slider
          title="亮度"
          value={map.brightness}
          max={200}
          step={1}
          suffix="%"
          disabled={!map.lights}
          change={(brightness) => change({ ...map, brightness })}
        />
        <Slider
          title="光晕"
          value={map.glow}
          max={100}
          step={1}
          suffix="%"
          disabled={!map.lights}
          change={(glow) => change({ ...map, glow })}
        />
      </Group>
    </>
  )
}
