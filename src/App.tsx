import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  Download,
  Maximize,
  Minimize,
  LoaderCircle,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import { DEFAULT_SETTINGS } from "./types";
import type { SceneAssets, Settings, ViewMode } from "./types";
import { closeScene, loadScene, maskUrl } from "./lib/scene";
import { downloadBlob, SceneRenderer } from "./lib/renderer";
import { sampleDesktop } from "./lib/desktop";
import { useVideo } from "./hooks/useVideo";
import { useWorkbenchMotion } from "./hooks/useWorkbenchMotion";
import { MediaPanel } from "./components/MediaPanel";
import { Preview } from "./components/Preview";

export default function App() {
  const [assets, setAssets] = useState<SceneAssets | null>(null);
  const [loadError, setLoadError] = useState("");
  const [mode, setMode] = useState<ViewMode>("effect");
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_SETTINGS });
  const [desktopMapping, setDesktopMapping] = useState({
    scale: 100,
    x: 0,
    y: 0,
  });
  const [exporting, setExporting] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [toast, setToast] = useState("");
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shell = useRef<HTMLDivElement>(null);
  const { panelVisible, togglePanel } = useWorkbenchMotion(shell);
  const media = useVideo();
  const isDesktop = media.desktop.active;
  const currentSettings = isDesktop
    ? { ...settings, ...desktopMapping }
    : settings;
  useEffect(() => {
    if (media.desktop.active) setMode("effect");
  }, [media.desktop.active]);

  useEffect(() => {
    let cancelled = false;
    let loaded: SceneAssets | undefined;
    loadScene()
      .then((scene) => {
        if (cancelled) closeScene(scene);
        else {
          loaded = scene;
          setAssets(scene);
        }
      })
      .catch((error) => {
        if (!cancelled) setLoadError(String(error.message));
      });
    return () => {
      cancelled = true;
      if (loaded) closeScene(loaded);
    };
  }, []);
  useEffect(() => {
    const change = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );
  const notify = useCallback((message: string) => {
    setToast(message);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setToast(""), 4200);
  }, []);
  const update = useCallback(
    (key: keyof Settings, value: number) => {
      if (isDesktop && (key === "scale" || key === "x" || key === "y"))
        setDesktopMapping((old) => ({ ...old, [key]: value }));
      else setSettings((old) => ({ ...old, [key]: value }));
    },
    [isDesktop],
  );
  const reset = useCallback(() => {
    if (isDesktop) setDesktopMapping({ scale: 100, x: 0, y: 0 });
    else setSettings((old) => ({ ...old, scale: 100, x: 0, y: 0 }));
  }, [isDesktop]);

  const exportScreenshot = async () => {
    if (
      !assets ||
      exporting ||
      media.loading ||
      media.seeking ||
      media.video?.seeking
    )
      return;
    setExporting(true);
    // Freeze at one real decoded frame while native-resolution assets load.
    const video = media.video;
    const capturedSrc = video?.currentSrc;
    const { active, crop, stretch } = media.desktop;
    const resume = !!video && !active && !video.paused;
    if (resume) video.pause();
    let frozen: HTMLCanvasElement | null = null;
    let full: SceneAssets | null = null;
    let compositor: SceneRenderer | null = null;
    let output: HTMLCanvasElement | null = null;
    try {
      if (active && (!video || video.readyState < 2 || !crop))
        throw new Error("正在等待共享窗口画面");
      if (media.ready && video && video.readyState >= 2) {
        frozen = document.createElement("canvas");
        if (active && crop) sampleDesktop(video, crop, frozen);
        else {
          frozen.width = video.videoWidth;
          frozen.height = video.videoHeight;
          frozen.getContext("2d")?.drawImage(video, 0, 0);
        }
      }
      full = await loadScene(true);
      output = document.createElement("canvas");
      compositor = new SceneRenderer(full);
      // Export always means the composed photograph, independent of inspection mode.
      compositor.render(
        output,
        frozen,
        currentSettings,
        "effect",
        full.meta.width,
        active && stretch,
      );
      const blob = await new Promise<Blob>((resolve, reject) =>
        output!.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("PNG生成失败"))),
          "image/png",
        ),
      );
      downloadBlob(
        blob,
        `北仑文化中心-灯带映射-${new Date().toISOString().replace(/[:.]/g, "-")}.png`,
      );
      notify("截图已导出 · 5712 × 4284");
    } catch (error) {
      notify(`截图失败：${error instanceof Error ? error.message : "请重试"}`);
    } finally {
      compositor?.dispose();
      if (full) closeScene(full);
      if (output) {
        output.width = 1;
        output.height = 1;
      }
      if (frozen) {
        frozen.width = 1;
        frozen.height = 1;
      }
      setExporting(false);
      if (
        resume &&
        video &&
        video.currentSrc === capturedSrc &&
        !media.desktop.videoRef.current?.srcObject
      )
        video.play().catch(() => {});
    }
  };
  const downloadMask = () => {
    const a = document.createElement("a");
    a.href = maskUrl(assets?.meta.revision);
    a.download = "北仑文化中心-灯带透明蒙版-5712x4284.png";
    a.click();
    notify("透明蒙版已下载 · 5712 × 4284");
  };
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await shell.current?.requestFullscreen();
    } catch {
      notify("浏览器未能进入全屏，请使用 F11。");
    }
  };
  return (
    <div className="app-shell" ref={shell}>
      <header className="app-header">
        <h1 aria-label="北仑文化中心 · 灯带映射">
          <span>北仑文化中心</span>
          <span className="title-divider" aria-hidden="true" />
          <span>灯带映射</span>
        </h1>
        <div className="header-actions">
          <button
            className="button"
            disabled={!assets || exporting || media.loading || media.seeking}
            onClick={exportScreenshot}
          >
            {exporting ? (
              <LoaderCircle className="spin" size={17} />
            ) : (
              <Camera size={17} />
            )}
            <span>{exporting ? "导出中" : "截图"}</span>
          </button>
          <button className="button" disabled={!assets} onClick={downloadMask}>
            <Download size={17} />
            <span>下载蒙版</span>
          </button>
          <span className="action-divider" aria-hidden="true" />
          <button
            className="button icon-button"
            onClick={toggleFullscreen}
            title={fullscreen ? "退出全屏" : "全屏"}
            aria-label={fullscreen ? "退出全屏" : "全屏"}
          >
            {fullscreen ? <Minimize size={17} /> : <Maximize size={17} />}
          </button>
          <button
            className="button icon-button"
            aria-label={panelVisible ? "收起参数" : "展开参数"}
            title={panelVisible ? "收起参数" : "展开参数"}
            aria-expanded={panelVisible}
            aria-controls="inspector"
            onClick={togglePanel}
          >
            {panelVisible ? (
              <PanelRightClose size={17} />
            ) : (
              <PanelRightOpen size={17} />
            )}
          </button>
        </div>
      </header>
      <main
        className={`workspace ${panelVisible ? "" : "panel-collapsed"}`}
        aria-busy={exporting}
      >
        <Preview
          assets={assets}
          settings={currentSettings}
          mode={mode}
          setMode={setMode}
          media={media}
          loadError={loadError}
        />
        <MediaPanel
          media={media}
          settings={currentSettings}
          update={update}
          reset={reset}
          visible={panelVisible}
        />
      </main>
      {toast && (
        <div className="toast" role="status">
          <Check size={16} />
          {toast}
        </div>
      )}
      {exporting && (
        <div className="export-status" role="status">
          <LoaderCircle className="spin" size={16} />
          正在生成原尺寸截图，请稍候…
        </div>
      )}
    </div>
  );
}
