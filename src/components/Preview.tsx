import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize, Minus, Plus, Scan } from "lucide-react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { SceneAssets, Settings, ViewMode } from "../types";
import type { VideoController } from "../hooks/useVideo";
import { SceneRenderer } from "../lib/renderer";
import { PlaybackBar } from "./PlaybackBar";
import { useTabIndicator } from "../hooks/useWorkbenchMotion";

interface Props {
  assets: SceneAssets | null;
  settings: Settings;
  mode: ViewMode;
  setMode: (mode: ViewMode) => void;
  media: VideoController;
  loadError: string;
}
export function Preview({
  assets,
  settings,
  mode,
  setMode,
  media,
  loadError,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  useTabIndicator(tabs, mode);
  const viewport = useRef<HTMLDivElement>(null);
  const renderer = useRef<SceneRenderer | null>(null);
  const current = useRef({ settings, mode });
  current.current = { settings, mode };
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(
    null,
  );
  const draw = useCallback(() => {
    if (canvas.current && renderer.current)
      renderer.current.render(
        canvas.current,
        media.video,
        current.current.settings,
        current.current.mode,
      );
  }, [media.video]);

  useEffect(() => {
    if (!assets) return;
    renderer.current = new SceneRenderer(assets);
    draw();
    return () => {
      renderer.current?.dispose();
      renderer.current = null;
    };
  }, [assets, draw]);
  useEffect(() => {
    draw();
  }, [draw, settings, mode, media.ready, media.frameRevision]);
  useEffect(() => {
    const video = media.video;
    if (!video || !media.ready || !media.playing || mode !== "effect") return;
    let cancelled = false;
    let id = 0;
    const useVideoFrames =
      typeof video.requestVideoFrameCallback === "function";
    const tick = () => {
      if (cancelled) return;
      draw();
      id = useVideoFrames
        ? video.requestVideoFrameCallback(tick)
        : requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelled = true;
      if (useVideoFrames) video.cancelVideoFrameCallback(id);
      else cancelAnimationFrame(id);
    };
  }, [media.video, media.ready, media.playing, mode, draw]);
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [mode]);
  useEffect(() => {
    const el = viewport.current;
    if (!el || mode !== "mask") return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      setZoom((z) =>
        Math.min(12, Math.max(1, z * Math.exp(-event.deltaY * 0.0015))),
      );
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [mode]);
  const down = (event: ReactPointerEvent) => {
    if (mode !== "mask") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, px: pan.x, py: pan.y };
  };
  const move = (event: ReactPointerEvent) => {
    if (!drag.current) return;
    setPan({
      x: drag.current.px + event.clientX - drag.current.x,
      y: drag.current.py + event.clientY - drag.current.y,
    });
  };
  return (
    <section className="preview-column" aria-label="建筑预览">
      <div className="preview-toolbar">
        <div
          ref={tabs}
          className="view-tabs"
          role="tablist"
          aria-label="预览模式"
        >
          {(
            [
              ["effect", "效果预览"],
              ["mask", "蒙版检查"],
              ["original", "原图"],
            ] as const
          ).map(([value, label]) => (
            <button
              role="tab"
              aria-selected={mode === value}
              key={value}
              className={mode === value ? "active" : ""}
              onClick={() => setMode(value)}
            >
              {label}
            </button>
          ))}
          <span className="tab-indicator" aria-hidden="true" />
        </div>
      </div>
      <div className="preview-stage">
        <div
          ref={viewport}
          className={`preview-viewport ${mode === "mask" ? "mask-view" : ""}`}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          <div
            className="canvas-frame"
            style={{
              transform:
                mode === "mask"
                  ? `translate(${pan.x}px,${pan.y}px) scale(${zoom})`
                  : undefined,
              transformOrigin: assets
                ? `${((assets.meta.bounds[0] + assets.meta.bounds[2] / 2) / assets.meta.width) * 100}% ${((assets.meta.bounds[1] + assets.meta.bounds[3] / 2) / assets.meta.height) * 100}%`
                : undefined,
            }}
          >
            <canvas
              ref={canvas}
              width={2284}
              height={1713}
              aria-label={
                mode === "mask"
                  ? "灯带透明蒙版"
                  : mode === "original"
                    ? "建筑原图"
                    : "建筑视频映射效果"
              }
            />
          </div>
          {!assets && (
            <div className="asset-loading" role="status">
              {loadError || "正在准备建筑场景…"}
            </div>
          )}
          {media.seeking && (
            <div className="seek-status" role="status">
              正在定位视频…
            </div>
          )}
          {mode === "mask" && (
            <div
              className="mask-tools"
              title="滚轮缩放 · 拖动查看"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                aria-label="缩小蒙版"
                onClick={() => setZoom((z) => Math.max(1, z / 1.4))}
              >
                <Minus size={15} />
              </button>
              <span className="zoom-value">{Math.round(zoom * 100)}%</span>
              <button
                aria-label="放大蒙版"
                onClick={() => setZoom((z) => Math.min(12, z * 1.4))}
              >
                <Plus size={15} />
              </button>
              <button
                aria-label="原始像素查看"
                title="原始像素 1:1"
                onClick={() => {
                  const width =
                    canvas.current?.getBoundingClientRect().width || 5712;
                  setZoom((z) => Math.min(12, 5712 / (width / z)));
                  setPan({ x: 0, y: 0 });
                }}
              >
                <Scan size={16} />
              </button>
              <button
                aria-label="适应画面"
                title="适应画面"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
              >
                <Maximize size={15} />
              </button>
            </div>
          )}
        </div>
      </div>
      <PlaybackBar media={media} />
    </section>
  );
}
