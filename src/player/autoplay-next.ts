// src/player/autoplay-next.ts
// Pure decision logic for the end-of-video autoplay countdown.

import { remainingSec, type SleepTimer } from './sleep-timer';

export const AUTOPLAY_COUNTDOWN_SEC = 5;

/**
 * Spec: countdown only when a next neighbor exists, the setting is on, and
 * no end-of-video sleep timer is armed (sleep wins). Everything else keeps
 * today's replay behavior.
 */
export function shouldAutoplayNext(
  hasNext: boolean,
  enabled: boolean,
  sleepAtEndArmed: boolean,
): boolean {
  return hasNext && enabled && !sleepAtEndArmed;
}

/**
 * Whether the end of a video in picture-in-picture starts the next one. There is
 * no countdown there to cancel, so whatever would have stopped it in the app has
 * to stop it here, including a sleep timer that has only just run out.
 */
export function shouldAdvanceInPiP({
  hasNext,
  enabled,
  sleepTimer,
  abLoopActive,
  nowMs,
}: {
  hasNext: boolean;
  enabled: boolean;
  sleepTimer: SleepTimer | null;
  abLoopActive: boolean;
  nowMs: number;
}): boolean {
  const timeIsUp =
    sleepTimer?.kind === 'minutes' && remainingSec(sleepTimer.endAtMs, nowMs) === 0;
  return (
    !abLoopActive && !timeIsUp && shouldAutoplayNext(hasNext, enabled, sleepTimer?.kind === 'endOfVideo')
  );
}
