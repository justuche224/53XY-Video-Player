import type { ShowPrefs } from '@/db/show-prefs-repo';
import { shouldAutoplayNext } from './autoplay-next';

export const CREDITS_CAPTURE_MIN_FRACTION = 0.75;
export const CREDITS_NUDGE_MIN_FRACTION = 0.9;
export const CREDITS_NUDGE_LIMIT = 2;

export function captureCreditsSec(positionSec: number, durationSec: number): number | null {
  if (!(durationSec > 0 && positionSec >= durationSec * CREDITS_CAPTURE_MIN_FRACTION)) return null;
  return Math.max(1, Math.round(durationSec - positionSec));
}

export function creditsMarkSec(durationSec: number, creditsSec: number | null): number | null {
  if (creditsSec === null || !(creditsSec > 0 && creditsSec <= durationSec / 2)) return null;
  return durationSec - creditsSec;
}

export interface CreditsCardInput {
  positionSec: number;
  durationSec: number;
  creditsSec: number | null;
  hasNext: boolean;
  autoplayEnabled: boolean;
  sleepAtEndArmed: boolean;
  appActive: boolean;
  playing: boolean;
  sheetOpen: boolean;
  abLoopActive: boolean;
  cancelled: boolean;
  openedPastMark: boolean;
}

export function shouldShowCreditsCard(input: CreditsCardInput): boolean {
  const mark = creditsMarkSec(input.durationSec, input.creditsSec);
  return mark !== null
    && input.positionSec >= mark
    && shouldAutoplayNext(input.hasNext, input.autoplayEnabled, input.sleepAtEndArmed)
    && input.appActive
    && input.playing
    && !input.sheetOpen
    && !input.abLoopActive
    && !input.cancelled
    && !input.openedPastMark;
}

export function shouldNudgeCredits(positionSec: number, durationSec: number, show: ShowPrefs): boolean {
  return show.creditsSec === null
    && show.creditsNudges < CREDITS_NUDGE_LIMIT
    && durationSec > 0
    && positionSec >= durationSec * CREDITS_NUDGE_MIN_FRACTION;
}
