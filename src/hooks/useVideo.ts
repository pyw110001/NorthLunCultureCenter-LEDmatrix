import { useCallback, useEffect, useRef, useState } from "react";
import { useDesktop } from "./useDesktop";

export function useVideo() {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const desktop = useDesktop(video);
  const [filename, setFilename] = useState("");
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [seeking, setSeeking] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [loop, setLoop] = useState(true);
  const [audio, setAudio] = useState({ volume: 0.8, muted: false });
  const audioPreference = useRef(audio);
  const lastAudibleVolume = useRef(0.8);
  const [error, setError] = useState("");
  const [frameRevision, setFrameRevision] = useState(0);
  const objectUrl = useRef("");

  const syncAudio = useCallback(() => {
    if (!video) return;
    const next = { volume: video.volume, muted: video.muted };
    audioPreference.current = next;
    if (next.volume > 0) lastAudibleVolume.current = next.volume;
    setAudio((old) =>
      old.volume === next.volume && old.muted === next.muted ? old : next,
    );
  }, [video]);

  useEffect(() => {
    if (!video) return;
    video.volume = audioPreference.current.volume;
    video.muted = audioPreference.current.muted;
    video.addEventListener("volumechange", syncAudio);
    syncAudio();
    return () => video.removeEventListener("volumechange", syncAudio);
  }, [video, syncAudio]);

  const changeVolume = useCallback(
    (value: number) => {
      if (!video || !Number.isFinite(value)) return;
      video.volume = Math.max(0, Math.min(1, value));
      video.muted = false;
      syncAudio();
    },
    [video, syncAudio],
  );

  const toggleMute = useCallback(() => {
    if (!video) return;
    if (video.muted || video.volume === 0) {
      if (video.volume === 0) video.volume = lastAudibleVolume.current;
      video.muted = false;
    } else video.muted = true;
    syncAudio();
  }, [video, syncAudio]);

  useEffect(() => {
    if (!video) return;
    const loaded = () => {
      if (!Number.isFinite(video.duration) || video.duration <= 0) {
        setLoading(false);
        setError("无法读取视频时长，请选择一个有效的视频文件。");
        return;
      }
      setDuration(video.duration);
      setLoading(false);
      setReady(true);
      setFrameRevision((n) => n + 1);
    };
    const play = () => setPlaying(true);
    const pause = () => setPlaying(false);
    const time = () => setCurrentTime(video.currentTime);
    const frame = () => setFrameRevision((n) => n + 1);
    const startSeek = () => setSeeking(true);
    const finishSeek = () => {
      setSeeking(false);
      setFrameRevision((n) => n + 1);
    };
    const fail = () => {
      if (!objectUrl.current) return;
      setReady(false);
      setLoading(false);
      setPlaying(false);
      setSeeking(false);
      setError(
        "此视频无法解码。请尝试 H.264 编码的 MP4 或 WebM；MOV／HEVC 的支持取决于浏览器。",
      );
    };
    const events = {
      loadeddata: loaded,
      play,
      pause,
      timeupdate: time,
      seeking: startSeek,
      seeked: finishSeek,
      loadedmetadata: frame,
      error: fail,
      ended: pause,
    };
    for (const [name, handler] of Object.entries(events))
      video.addEventListener(name, handler);
    return () => {
      for (const [name, handler] of Object.entries(events))
        video.removeEventListener(name, handler);
    };
  }, [video]);

  useEffect(() => {
    if (video) video.loop = loop;
  }, [loop, video]);
  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
    },
    [video],
  );

  const loadFile = useCallback(
    (file: File) => {
      if (!video) return;
      if (
        !file.size ||
        (!file.type.startsWith("video/") &&
          !/\.(mp4|webm|mov|m4v|ogv|ogg)$/i.test(file.name))
      ) {
        setError("请选择 MP4、WebM 或浏览器可播放的视频文件。");
        return;
      }
      desktop.stop();
      video.pause();
      video.removeAttribute("src");
      video.load();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = URL.createObjectURL(file);
      setReady(false);
      setLoading(true);
      setError("");
      setFilename(file.name);
      setCurrentTime(0);
      setDuration(0);
      setPlaying(false);
      setSeeking(false);
      video.src = objectUrl.current;
      video.load();
      setFrameRevision((n) => n + 1);
    },
    [video, desktop.stop],
  );

  const togglePlay = useCallback(() => {
    if (!video || !ready) return;
    if (video.paused) {
      video
        .play()
        .catch(() =>
          setError("播放未能开始，请再次点击播放，或更换视频格式。"),
        );
    } else video.pause();
  }, [video, ready]);

  const seek = useCallback(
    (time: number) => {
      if (video && ready) {
        const target = Math.max(0, Math.min(duration, time));
        if (Math.abs(video.currentTime - target) < 0.001) return;
        setSeeking(true);
        video.currentTime = target;
        setCurrentTime(target);
      }
    },
    [video, ready, duration],
  );

  return {
    desktop,
    video: desktop.active ? desktop.videoRef.current : video,
    setVideo,
    filename,
    ready: desktop.active ? !!desktop.crop : ready,
    loading: desktop.active ? !desktop.crop : loading,
    playing: desktop.active || playing,
    seeking: !desktop.active && seeking,
    duration,
    currentTime,
    loop,
    setLoop,
    volume: audio.volume,
    muted: audio.muted,
    changeVolume,
    toggleMute,
    error: desktop.error || (desktop.active ? "" : error),
    loadFile,
    togglePlay,
    seek,
    frameRevision,
  };
}

export type VideoController = ReturnType<typeof useVideo>;
