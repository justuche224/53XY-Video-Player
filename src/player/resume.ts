import { isCompleted } from '@/db/progress';
const RESUME_FLOOR_MS = 5_000;
export function shouldResume(positionMs: number, percent: number): boolean {
  return positionMs > RESUME_FLOOR_MS && !isCompleted(percent);
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export function resumeRewindMs(awayMs: number): number {
  if (!Number.isFinite(awayMs) || awayMs < 2 * MINUTE_MS) return 0;
  if (awayMs < HOUR_MS) return 3_000;
  if (awayMs < DAY_MS) return 10_000;
  if (awayMs < 7 * DAY_MS) return 20_000;
  return 30_000;
}

export function resumeTargetMs(savedMs: number, awayMs: number, enabled: boolean): number {
  return enabled ? Math.max(0, savedMs - resumeRewindMs(awayMs)) : savedMs;
}

// The stretch a resume rewind replays: from the rewound target up to the
// saved position. While playback is still inside it, progress keeps the
// saved position, so opens shorter than the rewind never walk it backwards.
export interface ResumeGap {
  fromSec: number;
  savedSec: number;
}

export function positionToStoreSec(positionSec: number, gap: ResumeGap | null): number {
  if (gap && positionSec >= gap.fromSec && positionSec < gap.savedSec) return gap.savedSec;
  return positionSec;
}
