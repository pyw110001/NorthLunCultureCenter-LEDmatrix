import { type RefObject } from 'react'
import type { Arena, Quality } from '../scene/arena'

export type Playback = {
  toggle: () => void
  capture: () => Promise<Blob>
}
export type WorkspaceProps = {
  arena: Arena
  original: boolean
  playback: RefObject<Playback | null>
  quality: Quality
  changeQuality: (value: Quality) => void
  notify: (msg: string) => void
  snapshot: () => void
}
export function asPNG(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('无法保存预览'))), 'image/png'),
  )
}
export function seconds(n: number) {
  return [Math.floor(n / 60), Math.floor(n % 60)].map((x) => String(x).padStart(2, '0')).join(':')
}
