import type { SQLiteDatabase } from 'expo-sqlite';

import { getSetting } from '@/db/settings-repo';

export const DOUBLE_TAP_OPTIONS = [5, 10, 15, 30] as const;
export const BOOST_RATE_OPTIONS = [1.5, 2, 2.5, 3] as const;
export const SKIP_INTRO_OPTIONS = [0, 60, 85, 90, 120] as const;

export type DoubleTapSec = (typeof DOUBLE_TAP_OPTIONS)[number];
export type BoostRate = (typeof BOOST_RATE_OPTIONS)[number];
/** Longest intro length or mark, in seconds. */
export const MAX_INTRO_SEC = 600;

export type SkipIntroSec = number;

export interface PlayerPrefs {
  doubleTapSec: DoubleTapSec;
  boostRate: BoostRate;
  rememberSpeed: boolean;
  resumeRewind: boolean;
  skipIntroSec: SkipIntroSec;
}

export const DEFAULT_PLAYER_PREFS: Readonly<PlayerPrefs> = {
  doubleTapSec: 10,
  boostRate: 2,
  rememberSpeed: true,
  resumeRewind: true,
  skipIntroSec: 85,
};

export function parseDoubleTapSec(value: string | null): DoubleTapSec {
  return DOUBLE_TAP_OPTIONS.find((option) => String(option) === value)
    ?? DEFAULT_PLAYER_PREFS.doubleTapSec;
}

export function parseBoostRate(value: string | null): BoostRate {
  return BOOST_RATE_OPTIONS.find((option) => String(option) === value)
    ?? DEFAULT_PLAYER_PREFS.boostRate;
}

export function parseRememberSpeed(value: string | null): boolean {
  return value === 'false' ? false : DEFAULT_PLAYER_PREFS.rememberSpeed;
}

export function parseResumeRewind(value: string | null): boolean {
  return value === 'false' ? false : DEFAULT_PLAYER_PREFS.resumeRewind;
}

export const playerPrefSettingKey = (name: keyof PlayerPrefs) => `player.${name}`;

/** Reads the stored resume-rewind pref directly; a failed read falls back to the default (on). */
export async function readResumeRewind(db: SQLiteDatabase): Promise<boolean> {
  try {
    return parseResumeRewind(await getSetting(db, playerPrefSettingKey('resumeRewind')));
  } catch {
    return DEFAULT_PLAYER_PREFS.resumeRewind;
  }
}

/** Any whole number of seconds from 0 (off) to MAX_INTRO_SEC; anything else is the default. */
export function parseSkipIntroSec(value: string | null): SkipIntroSec {
  return value !== null && /^\d+$/.test(value) && Number(value) <= MAX_INTRO_SEC
    ? Number(value)
    : DEFAULT_PLAYER_PREFS.skipIntroSec;
}

export function shouldShowSkipIntro(
  positionSec: number,
  durationSec: number,
  skipIntroSec: number,
  dismissed: boolean,
): boolean {
  return skipIntroSec > 0 && !dismissed && durationSec >= 600 && positionSec < 300;
}
