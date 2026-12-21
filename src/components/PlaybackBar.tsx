import {
  Pause,
  Play,
  Repeat2,
  Square,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { FRAME_LABEL } from "../lib/desktop";
import type { CSSProperties } from "react";
import type { VideoController } from "../hooks/useVideo";
import { formatTime } from "./MediaPanel";

export function PlaybackBar({ media }: { media: VideoController }) {
  if (media.desktop.active) {
    return (
      <div className="playback-bar desktop-bar" aria-label="桌面映射控制">
        <span className="live-status" role="status">
          {media.ready ? "实时映射" : "连接中"}
        </span>
        <span className="timecode">{FRAME_LABEL}</span>
        <button className="button stop-sharing" onClick={media.desktop.stop}>
          <Square size={12} fill="currentColor" />
          停止共享
        </button>
      </div>
    );
  }
  const silent = media.muted || media.volume === 0;
  const volume = silent ? 0 : Math.round(media.volume * 100);
  return (
    <div className="playback-bar" aria-label="播放控制">
      <button
        className="play-button"
        aria-label={media.playing ? "暂停" : "播放"}
        onClick={media.togglePlay}
        disabled={!media.ready}
      >
        {media.playing ? (
          <Pause size={21} fill="currentColor" />
        ) : (
          <Play size={21} fill="currentColor" />
        )}
      </button>
      <span className="timecode">
        {media.ready ? formatTime(media.currentTime) : "--:--"}
        <span> / {media.ready ? formatTime(media.duration) : "--:--"}</span>
      </span>
      <input
        className="timeline"
        type="range"
        aria-label="视频进度"
        min={0}
        max={media.duration || 1}
        step={0.01}
        disabled={!media.ready}
        value={media.currentTime}
        style={
          {
            "--fill": `${media.duration ? (media.currentTime / media.duration) * 100 : 0}%`,
          } as CSSProperties
        }
        onChange={(e) => media.seek(Number(e.target.value))}
      />
      <div
        className={`audio-controls ${silent ? "is-muted" : ""} ${!media.ready ? "is-disabled" : ""}`}
        aria-label="声音控制"
      >
        <button
          className="button icon-button volume-button"
          aria-label={silent ? "开启声音" : "静音"}
          aria-pressed={silent}
          title={silent ? "开启声音" : "静音"}
          disabled={!media.ready}
          onClick={media.toggleMute}
        >
          {silent ? (
            <VolumeX size={17} />
          ) : volume < 50 ? (
            <Volume1 size={17} />
          ) : (
            <Volume2 size={17} />
          )}
        </button>
        <input
          className="volume-slider"
          type="range"
          aria-label="音量"
          aria-valuetext={silent ? "静音" : `${volume}%`}
          title={`音量 ${volume}%`}
          min={0}
          max={100}
          step={1}
          value={volume}
          disabled={!media.ready}
          style={{ "--fill": `${volume}%` } as CSSProperties}
          onChange={(event) =>
            media.changeVolume(Number(event.target.value) / 100)
          }
        />
        <span className="volume-value" aria-hidden="true">
          {volume}%
        </span>
      </div>
      <label className="loop-toggle">
        <input
          type="checkbox"
          checked={media.loop}
          className="visually-hidden"
          onChange={(e) => media.setLoop(e.target.checked)}
        />
        <Repeat2 size={17} aria-hidden="true" />
        <span>循环</span>
      </label>
    </div>
  );
}
