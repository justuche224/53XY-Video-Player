import type { Cue } from './types';

/** How far back to walk looking for an overlapping long cue that is still active. */
const MAX_LOOKBACK = 512;

export interface SubtitleSearchHit {
  /** Original index of `cue` in the loaded cues array. */
  index: number;
  cue: Cue;
  /** Delay-adjusted start time in ms, clamped at 0. */
  displayStartMs: number;
}

/**
 * Case-insensitive substring search across subtitle cues.
 * An empty or whitespace-only query returns all cues.
 */
export function searchCues(
  cues: readonly Cue[],
  query: string,
  delayMs: number,
): SubtitleSearchHit[] {
  const needle = query.trim().toLowerCase();
  const hits: SubtitleSearchHit[] = [];

  for (let index = 0; index < cues.length; index += 1) {
    const cue = cues[index];
    if (needle.length === 0 || cue.text.toLowerCase().includes(needle)) {
      hits.push({
        index,
        cue,
        displayStartMs: Math.max(0, cue.startMs + delayMs),
      });
    }
  }

  return hits;
}

/**
 * Finds the index of the cue active at `positionMs` (adjusted for `delayMs`),
 * or the last cue starting at or before `positionMs - delayMs`, or `0` if
 * before the first cue, or `-1` if `cues` is empty.
 *
 * Delay convention matches `activeCues`: positive delay means subtitles appear
 * later, so lookup happens at `positionMs - delayMs`.
 */
export function findNearestCueIndex(
  cues: readonly Cue[],
  positionMs: number,
  delayMs: number,
): number {
  if (cues.length === 0) return -1;

  const t = positionMs - delayMs;

  // Binary search for the first cue starting strictly after `t`.
  let lo = 0;
  let hi = cues.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].startMs <= t) lo = mid + 1;
    else hi = mid;
  }

  if (lo === 0) return 0;

  const lastStarted = lo - 1;
  // Walk back briefly in case an earlier long cue (e.g. an ASS sign) is still
  // active even though `lastStarted` already ended.
  for (let i = lastStarted; i >= 0 && lastStarted - i < MAX_LOOKBACK; i -= 1) {
    if (cues[i].endMs > t) {
      return i;
    }
  }

  return lastStarted;
}
