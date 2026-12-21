import type { SceneAssets, Settings, ViewMode } from "../types";

function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("当前浏览器无法创建画布，请使用 Chrome 或 Edge。");
  return ctx;
}

function canvas(width = 1, height = 1) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  return element;
}

/** Single compositor shared by preview and native-resolution PNG export. */
export class SceneRenderer {
  private backdrop = canvas();
  private neutral = canvas();
  private mask = canvas();
  private clip = canvas();
  private light = canvas();
  private bloom = canvas();
  private width = 0;
  private suppression = -1;
  private ratio = 1;
  private dx = 0;
  private dy = 0;

  constructor(private assets: SceneAssets) {}

  private prepare(width: number, suppression: number) {
    const { meta } = this.assets;
    if (this.width !== width) {
      this.width = width;
      this.ratio = width / meta.width;
      const [x, y, w, h] = meta.bounds;
      this.dx = Math.round(x * this.ratio);
      this.dy = Math.round(y * this.ratio);
      const rw = Math.ceil(w * this.ratio);
      const rh = Math.ceil(h * this.ratio);
      for (const item of [
        this.neutral,
        this.mask,
        this.clip,
        this.light,
        this.bloom,
      ]) {
        item.width = rw;
        item.height = rh;
      }
      for (const [target, source] of [
        [this.neutral, this.assets.neutral],
        [this.mask, this.assets.mask],
        [this.clip, this.assets.clip],
      ] as const) {
        const k = source.width / meta.width;
        context(target).drawImage(
          source,
          x * k,
          y * k,
          w * k,
          h * k,
          0,
          0,
          rw,
          rh,
        );
      }
      const n = context(this.neutral);
      n.globalCompositeOperation = "destination-in";
      n.drawImage(this.clip, 0, 0);
      n.globalCompositeOperation = "source-over";
      this.backdrop.width = width;
      this.backdrop.height = Math.round((width * meta.height) / meta.width);
      this.suppression = -1;
    }
    if (suppression !== this.suppression) {
      const bg = context(this.backdrop);
      bg.globalAlpha = 1;
      bg.drawImage(
        this.assets.original,
        0,
        0,
        this.backdrop.width,
        this.backdrop.height,
      );
      bg.globalAlpha = suppression / 100;
      bg.drawImage(this.neutral, this.dx, this.dy);
      bg.globalAlpha = 1;
      this.suppression = suppression;
    }
  }

  render(
    target: HTMLCanvasElement,
    source: HTMLVideoElement | HTMLCanvasElement | null,
    settings: Settings,
    mode: ViewMode,
    width = 2284,
    stretch = false,
  ) {
    const { meta } = this.assets;
    if (mode === "mask") width = meta.width;
    const height = Math.round((width * meta.height) / meta.width);
    if (target.width !== width || target.height !== height) {
      target.width = width;
      target.height = height;
    }
    const ctx = context(target);
    ctx.clearRect(0, 0, width, height);
    if (mode === "mask") {
      // Transparent pixels reveal the CSS checkerboard, at native mask resolution.
      ctx.drawImage(this.assets.mask, 0, 0, width, height);
      return;
    }
    const isVideo = source instanceof HTMLVideoElement;
    const sourceWidth = source
      ? isVideo
        ? source.videoWidth
        : source.width
      : 0;
    const sourceHeight = source
      ? isVideo
        ? source.videoHeight
        : source.height
      : 0;
    const hasFrame =
      source &&
      sourceWidth > 0 &&
      sourceHeight > 0 &&
      (!isVideo || source.readyState >= 2);
    if (mode === "original" || !hasFrame) {
      ctx.drawImage(this.assets.original, 0, 0, width, height);
      return;
    }
    this.prepare(width, settings.suppression);
    ctx.drawImage(this.backdrop, 0, 0);
    const lc = context(this.light);
    const rw = this.light.width;
    const rh = this.light.height;
    lc.clearRect(0, 0, rw, rh);
    lc.globalCompositeOperation = "source-over";
    const fit =
      (Math.max(rw / sourceWidth, rh / sourceHeight) * settings.scale) / 100;
    const vw = stretch ? (rw * settings.scale) / 100 : sourceWidth * fit;
    const vh = stretch ? (rh * settings.scale) / 100 : sourceHeight * fit;
    lc.filter = `brightness(${settings.brightness}%)`;
    lc.drawImage(
      source,
      (rw - vw) / 2 + (settings.x / 100) * rw,
      (rh - vh) / 2 + (settings.y / 100) * rh,
      vw,
      vh,
    );
    lc.filter = "none";
    lc.globalCompositeOperation = "destination-in";
    lc.drawImage(this.mask, 0, 0);
    lc.globalCompositeOperation = "source-over";
    // Screen adds emission while black video leaves the neutralized facade dark.
    ctx.globalCompositeOperation = "screen";
    if (settings.glow > 0) {
      const bc = context(this.bloom);
      bc.clearRect(0, 0, rw, rh);
      bc.filter = `blur(${(0.7 + (settings.glow / 100) * 2.4) * this.ratio}px)`;
      bc.drawImage(this.light, 0, 0);
      bc.filter = "none";
      bc.globalCompositeOperation = "destination-in";
      bc.drawImage(this.clip, 0, 0);
      bc.globalCompositeOperation = "source-over";
      ctx.globalAlpha = (settings.glow / 100) * 0.22;
      ctx.drawImage(this.bloom, this.dx, this.dy);
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(this.light, this.dx, this.dy);
    ctx.globalCompositeOperation = "source-over";
  }

  dispose() {
    for (const item of [
      this.backdrop,
      this.neutral,
      this.mask,
      this.clip,
      this.light,
      this.bloom,
    ]) {
      item.width = 1;
      item.height = 1;
    }
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
