export interface ScreenRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WindowSize {
  width: number;
  height: number;
}

export interface PlayerTransitionPayload {
  videoId: string;
  thumbUri: string | null;
  sourceRect: ScreenRect;
  sourceRadius: number;
  aspectRatio: number;
  originWindow: WindowSize;
}

const DEFAULT_ASPECT_RATIO = 16 / 9;
const MIN_ASPECT_RATIO = 0.25;
const MAX_ASPECT_RATIO = 4;

/**
 * Computes the letterboxed (`contentFit="contain"`) video rect inside a player
 * viewport of `windowWidth × windowHeight`.
 */
export function computePlayerTargetRect(
  windowWidth: number,
  windowHeight: number,
  aspectRatio?: number | null,
): ScreenRect {
  const safeW = Math.max(1, windowWidth);
  const safeH = Math.max(1, windowHeight);
  const rawRatio =
    aspectRatio && Number.isFinite(aspectRatio) && aspectRatio > 0
      ? aspectRatio
      : DEFAULT_ASPECT_RATIO;
  const ratio = Math.min(MAX_ASPECT_RATIO, Math.max(MIN_ASPECT_RATIO, rawRatio));
  const viewportRatio = safeW / safeH;

  if (ratio > viewportRatio) {
    const width = safeW;
    const height = width / ratio;
    return { x: 0, y: (safeH - height) / 2, width, height };
  }
  const height = safeH;
  const width = height * ratio;
  return { x: (safeW - width) / 2, y: 0, width, height };
}

/**
 * Resolves a valid positive aspect ratio from video metadata, falling back to
 * the measured thumbnail rect ratio or 16:9.
 */
export function resolveVideoAspectRatio(
  video: { width?: number | null; height?: number | null },
  sourceRect?: ScreenRect | null,
): number {
  if (video.width && video.height && video.width > 0 && video.height > 0) {
    return video.width / video.height;
  }
  if (sourceRect && sourceRect.width > 0 && sourceRect.height > 0) {
    return sourceRect.width / sourceRect.height;
  }
  return DEFAULT_ASPECT_RATIO;
}

export interface MorphTransform {
  translateX: number;
  translateY: number;
  scaleX: number;
  scaleY: number;
  borderRadius: number;
  innerScaleX: number;
  innerScaleY: number;
}

/**
 * Computes pure-GPU FLIP transforms to morph a fixed-size container placed at
 * `targetRect` from `sourceRect` (`progress = 0`) to `targetRect`
 * (`progress = 1`), plus isotropic inner counter-scales so the thumbnail image
 * behaves like `contentFit="cover"` at every frame with zero aspect distortion
 * and zero per-frame Yoga layout passes.
 */
export function computeMorphTransform(
  sourceRect: ScreenRect,
  targetRect: ScreenRect,
  sourceRadius: number,
  progress: number,
): MorphTransform {
  'worklet';
  const safeDstW = Math.max(1, targetRect.width);
  const safeDstH = Math.max(1, targetRect.height);

  const srcCx = sourceRect.x + sourceRect.width / 2;
  const srcCy = sourceRect.y + sourceRect.height / 2;
  const dstCx = targetRect.x + safeDstW / 2;
  const dstCy = targetRect.y + safeDstH / 2;

  const startSx = Math.max(0.01, sourceRect.width / safeDstW);
  const startSy = Math.max(0.01, sourceRect.height / safeDstH);

  const inv = 1 - progress;
  const translateX = (srcCx - dstCx) * inv;
  const translateY = (srcCy - dstCy) * inv;
  const scaleX = Math.max(0.01, startSx + (1 - startSx) * progress);
  const scaleY = Math.max(0.01, startSy + (1 - startSy) * progress);

  const visualRadius = Math.max(0, sourceRadius * inv);
  const minScale = Math.max(0.15, Math.min(scaleX, scaleY));
  const borderRadius = Math.min(safeDstW / 2, safeDstH / 2, visualRadius / minScale);

  const coverScale = Math.max(scaleX, scaleY);
  const innerScaleX = coverScale / scaleX;
  const innerScaleY = coverScale / scaleY;

  return {
    translateX,
    translateY,
    scaleX,
    scaleY,
    borderRadius,
    innerScaleX,
    innerScaleY,
  };
}

/**
 * True when dismissing `/player` can accurately morph back into the tapped
 * source thumbnail: same video is still playing and the window orientation /
 * geometry hasn't shifted significantly (allowing for status/nav bar hiding
 * and edge-to-edge full-screen stage measurement).
 */
export function canReverseTransition(
  payload: PlayerTransitionPayload | null,
  currentWindow: WindowSize,
  currentVideoId: string,
): boolean {
  if (!payload) return false;
  if (payload.videoId !== currentVideoId) return false;
  const sameOrientation =
    (payload.originWindow.width >= payload.originWindow.height) ===
    (currentWindow.width >= currentWindow.height);
  if (!sameOrientation) return false;
  const dw = Math.abs(payload.originWindow.width - currentWindow.width);
  const dh = Math.abs(payload.originWindow.height - currentWindow.height);
  return dw <= 48 && dh <= 160;
}

/**
 * Lightweight ephemeral handoff store (mirrors `queue-store.ts`) so library
 * cards never subscribe to transition state and never re-render while scrolling.
 */
let pendingTransition: PlayerTransitionPayload | null = null;

export function stashPlayerTransition(payload: PlayerTransitionPayload): void {
  pendingTransition = payload;
}

export function peekPlayerTransition(videoId?: string): PlayerTransitionPayload | null {
  if (!pendingTransition) return null;
  if (videoId && pendingTransition.videoId !== videoId) return null;
  return pendingTransition;
}

/**
 * Clears the stashed payload. When `expected` is provided, only clears if the
 * stash still holds that exact payload so an unmounting player can never wipe
 * a transition freshly stashed for the next tap.
 */
export function clearPlayerTransition(expected?: PlayerTransitionPayload | null): void {
  if (expected && pendingTransition !== expected) return;
  pendingTransition = null;
}
