export const CLIP_LENGTH_OPTIONS = [5, 10, 15] as const;
export type ClipLengthSec = (typeof CLIP_LENGTH_OPTIONS)[number];

/**
 * Computes a `[startMs, endMs]` clip window of `lengthSec` seconds centered on
 * `positionMs`, clamped into `[0, durationMs]`. When `positionMs` is near the
 * start or end of the video, the window shifts inward so the clip still has
 * the full `lengthSec` duration whenever `durationMs >= lengthSec * 1000`.
 */
export function computeClipRange(
  positionMs: number,
  durationMs: number | null,
  lengthSec: number,
): { startMs: number; endMs: number } {
  const lengthMs = Number.isFinite(lengthSec) ? Math.max(0, Math.round(lengthSec * 1000)) : 0;
  const safePos = Number.isFinite(positionMs) ? Math.max(0, Math.round(positionMs)) : 0;
  const maxDuration =
    durationMs !== null && Number.isFinite(durationMs) && Math.round(durationMs) > 0
      ? Math.round(durationMs)
      : null;

  if (maxDuration !== null && maxDuration <= lengthMs) {
    return { startMs: 0, endMs: maxDuration };
  }

  const half = Math.floor(lengthMs / 2);
  let startMs = safePos - half;
  let endMs = startMs + lengthMs;

  if (startMs < 0) {
    startMs = 0;
    endMs = lengthMs;
  }

  if (maxDuration !== null && endMs > maxDuration) {
    endMs = maxDuration;
    startMs = Math.max(0, endMs - lengthMs);
  }

  return { startMs, endMs };
}
