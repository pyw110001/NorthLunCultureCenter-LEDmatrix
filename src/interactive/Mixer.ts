import type { Arena } from '../scene/arena'
import type { FieldMedia } from './particles/types'

// Mix just the input signal. A single snapshot is enough to interrupt a dissolve
// at any point. Once settled, the LED shader samples the native texture directly.
export class Mixer {
  private current: FieldMedia | null = null
  private start = -1
  private previous = document.createElement('canvas')
  private drawn = false
  private version = 0
  private lastVersion = -1
  private lastVideoTime = -1
  private lastPaint = -100
  constructor(
    private arena: Arena,
    private screen: HTMLCanvasElement,
    private thumb: HTMLCanvasElement,
  ) {
    this.previous.width = screen.width
    this.previous.height = screen.height
  }
  invalidate() {
    this.version++
  }
  standby() {
    if (!this.drawn) this.arena.setLive(this.screen)
  }
  freeze() {
    if (!this.drawn) return
    this.arena.setLive(this.screen)
    this.previous.getContext('2d')!.drawImage(this.screen, 0, 0)
    this.current = null
    this.start = -1
  }
  needsFrame(media: FieldMedia, now: number) {
    return this.current !== media || now - this.lastPaint >= 16 || this.lastVersion !== this.version
  }
  frame(media: FieldMedia, now: number, paused: boolean) {
    if (media instanceof HTMLVideoElement && (media.readyState < 2 || !media.videoWidth)) return false
    const { width: w, height: h } = this.screen
    if (!this.needsFrame(media, now)) return true
    if (this.current !== media) {
      this.freeze()
      this.current = media
      this.start = this.drawn && !matchMedia('(prefers-reduced-motion: reduce)').matches ? now : -1
      this.invalidate()
    }
    const video = media instanceof HTMLVideoElement
    const unchanged = video ? this.lastVideoTime === media.currentTime : paused
    if (this.start < 0 && this.lastVersion === this.version && unchanged) return true
    if (video) this.lastVideoTime = media.currentTime
    this.lastPaint = now
    this.lastVersion = this.version
    const ctx = this.screen.getContext('2d', { alpha: false })!
    ctx.drawImage(media, 0, 0, w, h)
    if (this.start >= 0) {
      const t = Math.min(1, (now - this.start) / 800)
      ctx.globalAlpha = 1 - t * t * (3 - 2 * t)
      ctx.drawImage(this.previous, 0, 0)
      ctx.globalAlpha = 1
      if (t >= 1) this.start = -1
    }
    this.thumb
      .getContext('2d', { alpha: false })!
      .drawImage(this.screen, 0, 0, this.thumb.width, this.thumb.height)
    this.arena.setLive(this.start >= 0 ? this.screen : media)
    this.drawn = true
    return true
  }
  dispose() {
    this.drawn = false
    this.arena.setLive(null)
  }
}
