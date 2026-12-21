import { useRef } from "react";
import { Crosshair, LoaderCircle } from "lucide-react";
import type { DesktopController } from "../hooks/useDesktop";
import { desktopCrop, FRAME_LABEL, FRAME_WIDTH } from "../lib/desktop";

export function DesktopSource({ desktop }: { desktop: DesktopController }) {
  const { crop, size, setOrigin } = desktop;
  const drag = useRef<{ x: number; y: number } | null>(null);
  const movable =
    crop && (crop.width < size.width || crop.height < size.height);
  return (
    <div hidden={!desktop.active}>
      <div className="source-preview desktop-preview has-media">
        <div
          className="desktop-image"
          style={{ aspectRatio: `${size.width} / ${size.height}` }}
        >
          <video
            ref={desktop.videoRef}
            muted
            playsInline
            aria-label="共享窗口画面"
          />
          {crop && (
            <div
              className="crop-frame"
              data-movable={!!movable}
              title={movable ? "拖动取景框定位" : FRAME_LABEL}
              style={{
                left: `${(100 * crop.x) / size.width}%`,
                top: `${(100 * crop.y) / size.height}%`,
                width: `${(100 * crop.width) / size.width}%`,
                height: `${(100 * crop.height) / size.height}%`,
              }}
              onPointerDown={(event) => {
                if (!movable || event.button !== 0) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                const box = event.currentTarget.getBoundingClientRect();
                drag.current = {
                  x: event.clientX - box.left,
                  y: event.clientY - box.top,
                };
              }}
              onPointerMove={(event) => {
                if (
                  !drag.current ||
                  !event.currentTarget.hasPointerCapture(event.pointerId)
                )
                  return;
                const box =
                  event.currentTarget.parentElement!.getBoundingClientRect();
                setOrigin(
                  desktopCrop(size.width, size.height, {
                    x:
                      ((event.clientX - box.left - drag.current.x) *
                        size.width) /
                      box.width,
                    y:
                      ((event.clientY - box.top - drag.current.y) *
                        size.height) /
                      box.height,
                  }),
                );
              }}
              onLostPointerCapture={() => {
                drag.current = null;
              }}
            />
          )}
        </div>
        {!crop && (
          <div className="source-empty">
            <LoaderCircle className="spin" size={18} />
            正在连接窗口
          </div>
        )}
      </div>
      {crop && (
        <>
          <div className="crop-info">
            <span>
              源 {size.width} × {size.height}
            </span>
            <span>
              {crop.width < FRAME_WIDTH
                ? `${crop.width} × ${crop.height} 放大`
                : "1:1 取景"}
            </span>
          </div>
          {movable && (
            <div className="crop-controls">
              {(["x", "y"] as const).map((axis) => {
                const max =
                  axis === "x"
                    ? size.width - crop.width
                    : size.height - crop.height;
                return (
                  <label key={axis}>
                    {axis.toUpperCase()}
                    <input
                      type="number"
                      aria-label={`取景框 ${axis.toUpperCase()}`}
                      min={0}
                      max={max}
                      value={crop[axis]}
                      disabled={!max}
                      onChange={(e) =>
                        setOrigin(
                          desktopCrop(size.width, size.height, {
                            ...crop,
                            [axis]: Number(e.target.value),
                          }),
                        )
                      }
                    />
                  </label>
                );
              })}
              <button
                className="text-button"
                onClick={() => setOrigin(undefined)}
                title="取景框居中"
              >
                <Crosshair size={14} />
                居中
              </button>
            </div>
          )}
          <div className="desktop-fit" role="group" aria-label="桌面映射方式">
            <button
              aria-pressed={desktop.stretch}
              onClick={() => desktop.setStretch(true)}
              title="将整个取景框拉伸至格栅外接矩形"
            >
              铺满格栅
            </button>
            <button
              aria-pressed={!desktop.stretch}
              onClick={() => desktop.setStretch(false)}
              title="保持画面比例，裁切上下边缘"
            >
              等比覆盖
            </button>
          </div>
        </>
      )}
    </div>
  );
}
