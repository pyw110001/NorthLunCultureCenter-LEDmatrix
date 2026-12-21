import { useCallback, useEffect, useRef, useState } from "react";
import { desktopCrop, type Point } from "../lib/desktop";

function release(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

export function useDesktop(fileVideo: HTMLVideoElement | null) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const request = useRef(0);
  const [active, setActive] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState("");
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [origin, setOrigin] = useState<Point>();
  const [stretch, setStretch] = useState(true);
  const crop =
    size.width && size.height
      ? desktopCrop(size.width, size.height, origin)
      : null;

  const stop = useCallback(() => {
    request.current++;
    release(stream.current);
    stream.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
    setChoosing(false);
    setSize({ width: 0, height: 0 });
    setOrigin(undefined);
    setError("");
  }, []);

  useEffect(() => {
    const video = videoRef.current!;
    let lastStream: MediaStream | null = null;
    let lastWidth = 0;
    let lastHeight = 0;
    const resize = () => {
      if (!stream.current || video.readyState < 2) return;
      // Chrome may supersample a captured tab as its viewport changes. Express
      // that tab in CSS pixels, but keep OS windows and screens in source pixels.
      const track = stream.current.getVideoTracks()[0];
      const settings = track.getSettings() as MediaTrackSettings & {
        screenPixelRatio?: number;
      };
      const ratio =
        settings.displaySurface === "browser"
          ? Math.max(1, settings.screenPixelRatio ?? 1)
          : 1;
      const width = Math.round(video.videoWidth / ratio);
      const height = Math.round(video.videoHeight / ratio);
      if (
        lastStream === stream.current &&
        lastWidth === width &&
        lastHeight === height
      )
        return;
      lastStream = stream.current;
      lastWidth = width;
      lastHeight = height;
      setSize({ width, height });
      setOrigin((old) => old && desktopCrop(width, height, old));
    };
    video.addEventListener("loadeddata", resize);
    video.addEventListener("resize", resize);
    // A captured tab's pixel ratio can settle after the video resize event.
    video.addEventListener("timeupdate", resize);
    window.addEventListener("pagehide", stop);
    return () => {
      video.removeEventListener("loadeddata", resize);
      video.removeEventListener("resize", resize);
      video.removeEventListener("timeupdate", resize);
      window.removeEventListener("pagehide", stop);
      request.current++;
      release(stream.current);
      stream.current = null;
      video.srcObject = null;
    };
  }, [stop]);

  const start = async () => {
    const video = videoRef.current;
    if (!video || choosing) return;
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError(
        "请用桌面 Chrome 或 Edge 打开本机地址或 HTTPS 页面，再选择共享窗口。",
      );
      return;
    }
    const id = ++request.current;
    setChoosing(true);
    setError("");
    let next: MediaStream;
    try {
      // Leave room for 4K desktops and a 2038-wide tab at 2x pixel density.
      const options = {
        video: {
          displaySurface: "window",
          resizeMode: "none",
          width: { max: 4096 },
          height: { max: 2160 },
          frameRate: { ideal: 30 },
        },
        audio: false,
        selfBrowserSurface: "exclude",
      };
      next = await navigator.mediaDevices.getDisplayMedia(options);
    } catch (e) {
      if (id !== request.current) return;
      setChoosing(false);
      const name = e instanceof DOMException ? e.name : "";
      setError(
        name === "NotAllowedError" || name === "AbortError"
          ? "未共享窗口。请重新选择并允许共享。"
          : "无法捕获画面，请检查系统录屏权限或更换窗口。",
      );
      return;
    }
    if (id !== request.current) {
      release(next);
      return;
    }
    setChoosing(false);
    const track = next.getVideoTracks()[0];
    if (!track || track.readyState === "ended") {
      release(next);
      setError("共享窗口已关闭，请重新选择。");
      return;
    }
    // Keep the current source intact until the picker actually returns a stream.
    fileVideo?.pause();
    release(stream.current);
    stream.current = next;
    track.addEventListener(
      "ended",
      () => {
        if (stream.current === next) stop();
      },
      { once: true },
    );
    setOrigin(undefined);
    setSize({ width: 0, height: 0 });
    setActive(true);
    video.srcObject = next;
    try {
      await video.play();
    } catch {
      if (stream.current !== next) return;
      stop();
      setError("无法播放共享画面，请重新选择窗口。");
    }
  };

  return {
    videoRef,
    active,
    choosing,
    error,
    size,
    crop,
    setOrigin,
    stretch,
    setStretch,
    start,
    stop,
  };
}

export type DesktopController = ReturnType<typeof useDesktop>;
