import type { SceneAssets, SceneMetadata } from "../types";

import { asset } from "../asset";
const BASE = "scene/";
const blobs = new Map<string, Promise<Blob>>();

async function image(name: string, width?: number, revision = "") {
  const key = `${name}?v=${revision}`;
  if (!blobs.has(key)) {
    blobs.set(
      key,
      fetch(asset(`${BASE}${key}`), { cache: "no-cache" })
        .then((res) => {
          if (!res.ok) throw new Error(`场景资源加载失败：${name}`);
          return res.blob();
        })
        .catch((error) => {
          blobs.delete(key);
          throw error;
        }),
    );
  }
  const blob = await blobs.get(key)!;
  return createImageBitmap(
    blob,
    width ? { resizeWidth: width, resizeQuality: "high" } : {},
  );
}

export async function loadScene(fullResolution = false): Promise<SceneAssets> {
  const response = await fetch(asset(`${BASE}scene.json`), { cache: "no-store" });
  if (!response.ok) throw new Error("无法加载建筑场景，请刷新后重试。");
  const meta: SceneMetadata = await response.json();
  const width = fullResolution ? undefined : Math.min(2284, meta.width);
  const loaded = await Promise.allSettled([
    image("original.jpg", width, meta.revision),
    image("neutral.jpg", width, meta.revision),
    image("led-mask.png", undefined, meta.revision),
    image("facade-clip.png", width, meta.revision),
  ]);
  if (loaded.some((result) => result.status === "rejected")) {
    loaded.forEach((result) => {
      if (result.status === "fulfilled") result.value.close();
    });
    throw new Error("建筑资源加载失败，请检查本地服务并刷新页面。");
  }
  const [original, neutral, mask, clip] = loaded.map(
    (result) => (result as PromiseFulfilledResult<ImageBitmap>).value,
  );
  return { meta, original, neutral, mask, clip };
}

export function closeScene(scene: SceneAssets) {
  scene.original.close();
  scene.neutral.close();
  scene.mask.close();
  scene.clip.close();
}

export function maskUrl(revision = "") {
  return asset(`${BASE}led-mask.png?v=${revision}`);
}
