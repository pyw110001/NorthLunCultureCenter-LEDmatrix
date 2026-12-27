import { Choose, Color, Fold, Slider } from '../../ui/Controls'
import { type Cursor, type Slats, type Spiral, glowLooks, spirals, waves } from './settings'

type Props<T> = { value: T; change: (next: T) => void }
type NumericKey<T> = { [K in keyof T]: T[K] extends number ? K : never }[keyof T]
type Range<T> = [NumericKey<T>, string, number, number, number?]

function sliders<T>({ value, change }: Props<T>, ranges: Range<T>[]) {
  return ranges.map(([key, title, min, max, step]) => (
    <Slider
      key={String(key)}
      title={title}
      value={Number(value[key])}
      min={min}
      max={max}
      step={step}
      change={(n) => change({ ...value, [key]: n })}
    />
  ))
}

export function SlatControls(props: Props<Slats>) {
  const { value: s, change } = props
  return (
    <>
      <Fold name="色彩">
        <Color name="主色" value={s.color} change={(color) => change({ ...s, color })} />
        <Color
          name="波峰高光"
          value={s.glintColor}
          change={(glintColor) => change({ ...s, glintColor })}
        />
      </Fold>
      <Fold name="动画参数">
        <Choose
          title="波形预设"
          items={Object.keys(waves)}
          value={s.preset}
          change={(name) => {
            const preset = name as keyof typeof waves
            change({ ...s, preset, ...waves[preset] })
          }}
        />
        {sliders(props, [
          ['speed', '运动速度', 0, 3],
          ['direction', '波向角度', 0, 360, 1],
          ['scale', '波浪尺度', 0.2, 4],
          ['chop', '波峰陡度', 0, 1.5],
          ['glint', '闪光强度', 0, 3],
        ])}
      </Fold>
      <Fold name="交互">
        {sliders(props, [
          ['cursorSize', '光迹半径', 10, 200, 1],
          ['cursorStrength', '光迹强度', 0, 3],
          ['trail', '拖尾长度', 0.1, 5],
          ['swirl', '涡流强度', 0, 2],
          ['lean', '倾斜程度', 0, 1],
        ])}
      </Fold>
      <Fold name="格栅与透视" closed>
        {sliders(props, [
          ['slatWidth', '栅条宽度', 2, 48, 1],
          ['slatHeight', '栅条高度', 3, 120, 1],
          ['gap', '间距', 0, 32, 1],
          ['roundness', '圆角', 0, 1],
          ['stretch', '伸缩幅度', 0, 0.95],
          ['perspective', '透视强度', 0, 1],
          ['fog', '雾化程度', 0, 1],
          ['contrast', '对比度', 0.2, 4],
        ])}
      </Fold>
    </>
  )
}

export function SpiralControls(props: Props<Spiral>) {
  const { value: s, change } = props
  return (
    <>
      <Fold name="色彩">
        <Choose
          title="螺旋预设"
          items={Object.keys(spirals)}
          value={s.preset}
          change={(name) => {
            const preset = name as keyof typeof spirals
            change({ ...s, preset, ...spirals[preset] })
          }}
        />
        {s.colors.map((color, i) => (
          <Color
            key={i}
            name={['主色', '辅色', '强调色'][i]}
            value={color}
            change={(next) => change({ ...s, colors: s.colors.map((c, j) => (i === j ? next : c)) })}
          />
        ))}
      </Fold>
      <Fold name="动画参数">
        <Choose
          title="旋转方向"
          items={['顺时针', '逆时针']}
          value={s.direction}
          change={(direction) => change({ ...s, direction })}
        />
        {sliders(props, [
          ['lines', '光线数量', 1, 24, 1],
          ['layers', '纵深层数', 1, 4, 1],
          ['thickness', '光线宽度', 0.1, 6],
          ['twist', '扭转程度', -3, 3],
          ['speed', '穿行速度', -3, 3],
          ['spin', '自转速度', 0, 2],
          ['mouseStrength', '牵引强度', 0, 3],
        ])}
      </Fold>
      <Fold name="高级参数" closed>
        {sliders(props, [
          ['warp', '波动幅度', 0, 2],
          ['streaks', '流光强度', 0, 1],
          ['depth', '隧道纵深', 0.2, 3],
          ['blur', '近景虚化', 0, 2],
          ['glow', '辉光', 0, 3],
        ])}
        {s.colors.length > 1 &&
          sliders(props, [
            ['colorSpread', '色彩跨度', 0, 6],
            ['colorSpeed', '变色速度', 0, 2],
          ])}
      </Fold>
    </>
  )
}

export function CursorControls(props: Props<Cursor>) {

  const { value: s, change } = props
  return (
    <>
      <Fold name="色彩">
        <Choose
          title="光迹预设"
          items={Object.keys(glowLooks)}
          value={s.preset}
          change={(name) => {
            const preset = name as keyof typeof glowLooks
            change({ ...s, preset, ...glowLooks[preset] })
          }}
        />
        <Color name="主色" value={s.color} change={(color) => change({ ...s, color })} />
        <Color
          name="尾光色"
          value={s.secondaryColor}
          change={(secondaryColor) => change({ ...s, secondaryColor })}
        />
      </Fold>
      <Fold name="交互">
        {sliders(props, [
          ['trailWidth', '笔触宽度', 1, 40, 0.5],
          ['linger', '停留时间（秒）', 0.3, 5, 0.1],
          ['followSpeed', '跟随速度', 0, 1, 0.05],
        ])}
        <div className="control">
          <span>点击绽放</span>
          <button
            role="switch"
            aria-label="点击绽放"
            aria-checked={s.clickBurst}
            className="switch"
            onClick={() => change({ ...s, clickBurst: !s.clickBurst })}
          >
            <span />
          </button>
        </div>
      </Fold>
      <Fold name="灯光">
        {sliders(props, [
          ['intensity', '光迹强度', 0.3, 3, 0.05],
          ['glow', '辉光', 0, 3, 0.05],
          ['hotspot', '亮芯强度', 0, 2, 0.05],
          ['grain', '颗粒感', 0, 0.3],
        ])}
        <Choose
          title="画质"
          items={['低', '中', '高']}
          value={s.quality}
          change={(quality) => change({ ...s, quality: quality as Cursor['quality'] })}
        />
      </Fold>
    </>
  )
}
