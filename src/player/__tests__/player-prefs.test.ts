import type { SQLiteDatabase } from 'expo-sqlite';

import { getSetting } from '@/db/settings-repo';
import {
  BOOST_RATE_OPTIONS,
  DEFAULT_PLAYER_PREFS,
  DOUBLE_TAP_OPTIONS,
  SKIP_INTRO_OPTIONS,
  parseBoostRate,
  parseDoubleTapSec,
  parseRememberSpeed,
  parseResumeRewind,
  parseSkipIntroSec,
  readResumeRewind,
  shouldShowSkipIntro,
} from '../player-prefs';

jest.mock('@/db/settings-repo', () => ({ getSetting: jest.fn() }));

describe('readResumeRewind', () => {
  const db = {} as SQLiteDatabase;
  const get = getSetting as jest.Mock;

  it('defaults to on when unset', async () => {
    get.mockResolvedValueOnce(null);
    await expect(readResumeRewind(db)).resolves.toBe(true);
    expect(get).toHaveBeenCalledWith(db, 'player.resumeRewind');
  });

  it('is off when stored off', async () => {
    get.mockResolvedValueOnce('false');
    await expect(readResumeRewind(db)).resolves.toBe(false);
  });

  it('falls back to on when the read fails', async () => {
    get.mockRejectedValueOnce(new Error('boom'));
    await expect(readResumeRewind(db)).resolves.toBe(true);
  });
});

describe('player preferences', () => {
  it('defines the supported options and defaults', () => {
    expect(DOUBLE_TAP_OPTIONS).toEqual([5, 10, 15, 30]);
    expect(BOOST_RATE_OPTIONS).toEqual([1.5, 2, 2.5, 3]);
    expect(SKIP_INTRO_OPTIONS).toEqual([0, 60, 85, 90, 120]);
    expect(DEFAULT_PLAYER_PREFS).toEqual({
      doubleTapSec: 10,
      boostRate: 2,
      rememberSpeed: true,
      resumeRewind: true,
      skipIntroSec: 85,
    });
  });

  it.each([5, 10, 15, 30])('parses a %ss double tap', (value) => {
    expect(parseDoubleTapSec(String(value))).toBe(value);
  });

  it.each([1.5, 2, 2.5, 3])('parses a %sx boost', (value) => {
    expect(parseBoostRate(String(value))).toBe(value);
  });

  it.each([0, 60, 85, 90, 120, 1, 107, 600])('parses a %ss intro skip', (value) => {
    expect(parseSkipIntroSec(String(value))).toBe(value);
  });

  it.each([null, '', ' ', 'nope', 'NaN', 'Infinity', '-1', '999', '5s'])(
    'returns defaults for invalid numeric values (%s)',
    (value) => {
      expect(parseDoubleTapSec(value)).toBe(10);
      expect(parseBoostRate(value)).toBe(2);
      expect(parseSkipIntroSec(value)).toBe(85);
    },
  );

  it('uses defaults for numeric values between supported options', () => {
    expect(parseDoubleTapSec('12')).toBe(10);
    expect(parseBoostRate('2.25')).toBe(2);
  });

  it('accepts any whole-second intro length up to 600', () => {
    expect(parseSkipIntroSec('87')).toBe(87);
  });

  it.each(['601', '1.5', '60.0', '1e2'])('rejects an intro skip of %s', (value) => {
    expect(parseSkipIntroSec(value)).toBe(85);
  });

  it.each([
    ['true', true],
    ['false', false],
    [null, true],
    ['', true],
    ['0', true],
    ['invalid', true],
  ] as const)('parses remember speed (%s)', (value, expected) => {
    expect(parseRememberSpeed(value)).toBe(expected);
  });

  it.each([
    [null, true],
    ['true', true],
    ['false', false],
    ['0', true],
  ] as const)('parses resume rewind (%s)', (value, expected) => {
    expect(parseResumeRewind(value)).toBe(expected);
  });
});

describe('shouldShowSkipIntro', () => {
  it.each([
    [0, 600, 85, false, true],
    [299.99, 600, 120, false, true],
    [300, 600, 85, false, false],
    [450, 1200, 85, false, false],
    [0, 599.99, 85, false, false],
    [0, 0, 85, false, false],
    [0, 600, 0, false, false],
    [0, 600, -1, false, false],
    [0, 600, 85, true, false],
  ] as const)(
    'at %ss of %ss with a %ss skip and dismissed=%s returns %s',
    (position, duration, skip, dismissed, expected) => {
      expect(shouldShowSkipIntro(position, duration, skip, dismissed)).toBe(expected);
    },
  );
});
