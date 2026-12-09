import type { Moment } from '@/moments/types';

/**
 * Returns the moment closest to `targetSec` within a duration-scaled tolerance
 * (`Math.min(10, Math.max(2, durationSec * 0.015))` seconds), or `null` when
 * no saved moment is close enough.
 */
export function nearestMomentForScrub(
  moments: readonly Moment[],
  targetSec: number,
  durationSec: number,
): Moment | null {
  if (moments.length === 0 || !Number.isFinite(targetSec)) return null;

  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  const toleranceSec = Math.min(10, Math.max(2, safeDuration * 0.015));

  let best: Moment | null = null;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const moment of moments) {
    const momentSec = moment.positionMs / 1000;
    const dist = Math.abs(momentSec - targetSec);
    if (dist <= toleranceSec && dist < bestDist) {
      best = moment;
      bestDist = dist;
    }
  }

  return best;
}

/**
 * Finds the adjacent saved moment relative to `currentSec`:
 * - `'next'`: earliest moment strictly after `currentSec + 0.5`
 * - `'prev'`: latest moment strictly before `currentSec - 1.5`
 *
 * Works regardless of the input array's ordering.
 */
export function adjacentMoment(
  moments: readonly Moment[],
  currentSec: number,
  dir: 'prev' | 'next',
): Moment | null {
  if (moments.length === 0 || !Number.isFinite(currentSec)) return null;

  if (dir === 'next') {
    const thresholdSec = currentSec + 0.5;
    let best: Moment | null = null;
    for (const moment of moments) {
      const sec = moment.positionMs / 1000;
      if (sec > thresholdSec && (best === null || moment.positionMs < best.positionMs)) {
        best = moment;
      }
    }
    return best;
  }

  const thresholdSec = currentSec - 1.5;
  let best: Moment | null = null;
  for (const moment of moments) {
    const sec = moment.positionMs / 1000;
    if (sec < thresholdSec && (best === null || moment.positionMs > best.positionMs)) {
      best = moment;
    }
  }
  return best;
}
