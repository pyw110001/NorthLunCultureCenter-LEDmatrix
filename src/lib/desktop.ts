export const FRAME_WIDTH = 2038;
export const FRAME_HEIGHT = 800;
export const FRAME_LABEL = `${FRAME_WIDTH} × ${FRAME_HEIGHT}`;

export interface Point {
  x: number;
  y: number;
}

export interface Crop extends Point {
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
}

// Coordinates refer to the source, never to the scaled inspector thumbnail.
export function desktopCrop(
  width: number,
  height: number,
  origin?: Point,
): Crop {
  const scale = Math.min(1, width / FRAME_WIDTH, height / FRAME_HEIGHT);
  const w = Math.max(1, Math.round(FRAME_WIDTH * scale));
  const h = Math.max(1, Math.round(FRAME_HEIGHT * scale));
  const clamp = (value: number, max: number) =>
    Math.max(0, Math.min(max, Math.round(value)));
  return {
    x: clamp(origin?.x ?? (width - w) / 2, width - w),
    y: clamp(origin?.y ?? (height - h) / 2, height - h),
    width: w,
    height: h,
    sourceWidth: width,
    sourceHeight: height,
  };
}

// Both the live preview and the full-resolution export use this exact sampling step.
export function sampleDesktop(
  video: HTMLVideoElement,
  crop: Crop,
  target: HTMLCanvasElement,
) {
  if (target.width !== FRAME_WIDTH) target.width = FRAME_WIDTH;
  if (target.height !== FRAME_HEIGHT) target.height = FRAME_HEIGHT;
  const ctx = target.getContext("2d")!;
  const { x, y, width, height } = crop;
  const sx = video.videoWidth / crop.sourceWidth;
  const sy = video.videoHeight / crop.sourceHeight;
  ctx.clearRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
  ctx.drawImage(
    video,
    x * sx,
    y * sy,
    width * sx,
    height * sy,
    0,
    0,
    FRAME_WIDTH,
    FRAME_HEIGHT,
  );
  return target;
}
