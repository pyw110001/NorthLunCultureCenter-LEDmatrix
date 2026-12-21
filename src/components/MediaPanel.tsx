import {
  FolderOpen,
  LockKeyhole,
  Pause,
  Play,
  LoaderCircle,
  MonitorUp,
  RotateCcw,
} from "lucide-react";
import { useRef, useState } from "react";
import type { DragEvent } from "react";
import type { VideoController } from "../hooks/useVideo";
import type { Settings } from "../types";
import { RangeControl } from "./RangeControl";
import { DesktopSource } from "./DesktopSource";
import { FRAME_LABEL } from "../lib/desktop";

interface Props {
  media: VideoController;
  settings: Settings;
  update: (key: keyof Settings, value: number) => void;
  reset: () => void;
  visible: boolean;
}
export function MediaPanel({ media, settings, update, reset, visible }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const { desktop } = media;
  const [dragging, setDragging] = useState(false);
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) media.loadFile(file);
  };
  return (
    <aside
      id="inspector"
      className="inspector"
      aria-label="画面来源与映射参数"
      aria-hidden={!visible}
      inert={!visible}
    >
      <section className="media-section">
        <div className="section-heading">
          <h2>{desktop.active ? "桌面映射" : "视频素材"}</h2>
          <div className="source-actions">
            {media.filename && !desktop.active && (
              <button
                className="text-button"
                onClick={() => input.current?.click()}
                title="更换视频"
              >
                <FolderOpen size={14} />
                更换视频
              </button>
            )}
            <button
              className="text-button"
              onClick={desktop.start}
              disabled={desktop.choosing}
              title={`选择窗口或屏幕，截取 ${FRAME_LABEL} 画面`}
            >
              {desktop.choosing ? (
                <LoaderCircle className="spin" size={14} />
              ) : (
                <MonitorUp size={15} />
              )}
              {desktop.choosing
                ? "等待选择"
                : desktop.active
                  ? "更换窗口"
                  : "桌面映射"}
            </button>
          </div>
        </div>
        <DesktopSource desktop={desktop} />
        <div
          hidden={desktop.active}
          className={`source-preview dropzone ${media.ready ? "has-media" : ""} ${dragging ? "is-dragging" : ""}`}
          title={media.filename || "拖入本地视频"}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(event) => {
            if (
              !(
                event.relatedTarget instanceof Node &&
                event.currentTarget.contains(event.relatedTarget)
              )
            )
              setDragging(false);
          }}
          onDrop={drop}
        >
          <input
            ref={input}
            className="visually-hidden"
            type="file"
            accept="video/*,.mp4,.webm,.mov,.m4v"
            aria-label="选择本地视频"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) media.loadFile(file);
              e.target.value = "";
            }}
          />
          <video
            ref={media.setVideo}
            playsInline
            preload="auto"
            aria-label="源视频"
            onClick={media.togglePlay}
          />
          {!media.ready && (
            <div className="source-empty">
              {media.loading ? (
                <>
                  <LoaderCircle className="spin" size={18} />
                  <span>正在读取视频</span>
                </>
              ) : (
                <>
                  <button
                    className="button import-button"
                    onClick={() => input.current?.click()}
                  >
                    <FolderOpen size={15} />
                    选择视频
                  </button>
                  <span>拖入本地视频</span>
                </>
              )}
            </div>
          )}
          {media.ready && (
            <button
              className="source-play"
              aria-label={media.playing ? "暂停源视频" : "播放源视频"}
              onClick={media.togglePlay}
            >
              {media.playing ? (
                <Pause size={16} fill="currentColor" />
              ) : (
                <Play size={16} fill="currentColor" />
              )}
            </button>
          )}
          {media.ready && (
            <span className="source-duration">
              {formatTime(media.duration)}
            </span>
          )}
        </div>
        {media.filename && !desktop.active && (
          <p className="source-filename" title={media.filename}>
            {media.filename}
          </p>
        )}
        {media.error && (
          <p className="media-error" role="alert">
            {media.error}
          </p>
        )}
      </section>
      <section className="controls-section">
        <div className="section-heading">
          <h2>映射调整</h2>
          <button
            className="text-button"
            aria-label="重置映射"
            title="重置映射"
            onClick={reset}
            disabled={!media.ready}
          >
            <RotateCcw size={14} />
            重置
          </button>
        </div>
        <RangeControl
          label="缩放"
          min={25}
          max={300}
          value={settings.scale}
          suffix="%"
          disabled={!media.ready}
          onChange={(v) => update("scale", v)}
        />
        <RangeControl
          label="水平位置"
          min={-100}
          max={100}
          value={settings.x}
          disabled={!media.ready}
          onChange={(v) => update("x", v)}
        />
        <RangeControl
          label="垂直位置"
          min={-100}
          max={100}
          value={settings.y}
          disabled={!media.ready}
          onChange={(v) => update("y", v)}
        />
      </section>
      <section className="controls-section effects-section">
        <div className="section-heading">
          <h2>发光效果</h2>
        </div>
        <RangeControl
          label="亮度"
          min={0}
          max={200}
          value={settings.brightness}
          suffix="%"
          disabled={!media.ready}
          onChange={(v) => update("brightness", v)}
        />
        <RangeControl
          label="柔光"
          min={0}
          max={100}
          value={settings.glow}
          suffix="%"
          disabled={!media.ready}
          onChange={(v) => update("glow", v)}
        />
        <RangeControl
          label="原灯压制"
          min={0}
          max={100}
          value={settings.suppression}
          suffix="%"
          disabled={!media.ready}
          onChange={(v) => update("suppression", v)}
        />
      </section>
      <p className="privacy">
        <LockKeyhole size={13} />
        画面仅在本机处理
      </p>
    </aside>
  );
}

export function formatTime(value: number) {
  if (!Number.isFinite(value)) return "--:--";
  const seconds = Math.floor(value % 60);
  const minutes = Math.floor(value / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
