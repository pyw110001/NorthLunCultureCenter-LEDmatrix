export type ViewMode = "effect" | "mask" | "original";

export interface Settings {
  scale: number;
  x: number;
  y: number;
  brightness: number;
  glow: number;
  suppression: number;
}

export const DEFAULT_SETTINGS: Settings = {
  scale: 100,
  x: 0,
  y: 0,
  brightness: 100,
  glow: 20,
  suppression: 100,
};

export interface SceneMetadata {
  revision: string;
  width: number;
  height: number;
  bounds: [number, number, number, number];
}

export interface SceneAssets {
  meta: SceneMetadata;
  original: ImageBitmap;
  neutral: ImageBitmap;
  mask: ImageBitmap;
  clip: ImageBitmap;
}
