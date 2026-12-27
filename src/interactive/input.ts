export type Point = { u: number; v: number }
export class PointerEnvelope {
  private target: Point = { u: 0.5, v: 0.5 }
  private buttons = 0
  private inside = false
  private stroke = 0
  private burst = false
  u = 0.5
  v = 0.5
  hover = 0
  pressure = 0
  strength = 0
  point(p: Point, buttons: number) {
    if (!this.inside) this.stroke++
    if ((!this.inside && this.hover < 0.01) || (buttons & 2 && !(this.buttons & 2))) {
      this.u = p.u
      this.v = p.v
    }
    if (buttons & 2 && !(this.buttons & 2)) this.burst = true
    this.inside = true
    this.target = p
    this.buttons = buttons
  }
  leave() {
    this.inside = false
    this.buttons = 0
  }
  sample(dt: number, wrap: boolean) {
    const follow = (value: number, goal: number, speed: number) =>
      value + (goal - value) * (1 - Math.exp(-dt * speed))
    const down = (this.buttons & 1) !== 0
    const repel = (this.buttons & 2) !== 0
    let dx = this.target.u - this.u
    if (wrap) dx -= Math.round(dx)
    this.u += follow(0, dx, 36)
    if (wrap) this.u -= Math.floor(this.u)
    this.v = follow(this.v, this.target.v, 36)
    this.hover = follow(this.hover, +this.inside, this.inside ? 17 : 8)
    this.pressure = follow(this.pressure, +(down && !repel), down || repel ? 15 : 8)
    this.strength = follow(this.strength, repel ? -1.2 : +down, this.buttons ? 15 : 8)
    const burst = this.burst
    this.burst = false
    return {
      u: this.u,
      v: this.v,
      active: this.inside,
      // Effects with their own spring need the raw target and stroke boundary.
      target: this.target,
      stroke: this.stroke,
      pressure: this.pressure,
      strength: this.strength,
      hover: this.hover,
      burst,
    }
  }
}

export function containedPoint(x: number, y: number, rect: DOMRect): Point | null {
  const w = Math.min(rect.width, rect.height * 2),
    h = w / 2
  const u = (x - rect.left - (rect.width - w) / 2) / w
  const v = (y - rect.top - (rect.height - h) / 2) / h
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? { u, v } : null
}
