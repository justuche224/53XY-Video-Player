import type { SQLiteDatabase } from 'expo-sqlite';
import {
  clearShowPrefs,
  EMPTY_SHOW_PREFS,
  getShowPrefs,
  incrementCreditsNudges,
  patchShowPrefs,
} from '../show-prefs-repo';

const showKey = 'boston legal';
const emptyRow = {
  intro_sec: null,
  intro_start_sec: null,
  credits_sec: null,
  rate: null,
  audio_language: null,
  audio_name: null,
  audio_index: null,
  subtitle_language: null,
  subtitle_name: null,
  subtitle_index: null,
  display_mode: null,
  credits_nudges: 0,
};

function makeFakeDb(row: unknown = null) {
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  const db = {
    async runAsync(sql: string, params: unknown[]) {
      calls.push({ sql, params });
    },
    async getFirstAsync(sql: string, params: unknown[]) {
      calls.push({ sql, params });
      return row;
    },
  } as unknown as SQLiteDatabase;
  return { db, calls };
}

describe('getShowPrefs', () => {
  it('returns empty preferences when there is no row', async () => {
    const { db } = makeFakeDb();
    expect(await getShowPrefs(db, showKey)).toEqual(EMPTY_SHOW_PREFS);
    expect(EMPTY_SHOW_PREFS).toEqual({
      introSec: null,
      introStartSec: null,
      creditsSec: null,
      rate: null,
      audio: null,
      subtitle: null,
      displayMode: null,
      creditsNudges: 0,
    });
  });

  it('maps the stored off sentinel to off', async () => {
    const { db } = makeFakeDb({ ...emptyRow, subtitle_language: '__off__' });
    expect((await getShowPrefs(db, showKey)).subtitle).toBe('off');
  });

  it('maps stored audio fields to track memory', async () => {
    const { db } = makeFakeDb({
      ...emptyRow,
      audio_language: 'en',
      audio_name: 'Commentary',
      audio_index: 1,
    });
    expect((await getShowPrefs(db, showKey)).audio).toEqual({
      language: 'en',
      name: 'Commentary',
      index: 1,
    });
  });

  it('maps a stored intro start', async () => {
    const { db, calls } = makeFakeDb({ ...emptyRow, intro_start_sec: 130 });
    expect((await getShowPrefs(db, showKey)).introStartSec).toBe(130);
    expect(calls[0].sql).toContain('intro_start_sec');
  });

  it('returns null audio when all three audio fields are null', async () => {
    const { db } = makeFakeDb(emptyRow);
    expect((await getShowPrefs(db, showKey)).audio).toBeNull();
  });
});

describe('patchShowPrefs', () => {
  it('upserts just the supplied rate and the timestamp', async () => {
    const { db, calls } = makeFakeDb();
    await patchShowPrefs(db, 'boston legal', { rate: 1.25 }, 5);
    expect(calls).toHaveLength(1);
    const { sql, params } = calls[0];
    expect(sql).toMatch(/INSERT INTO show_prefs\s*\(show_key, rate, updated_at\)/);
    expect(sql).toMatch(
      /ON CONFLICT\(show_key\) DO UPDATE SET\s+rate = excluded\.rate,\s+updated_at = excluded\.updated_at\s*$/,
    );
    expect(params).toEqual(['boston legal', 1.25, 5]);
  });

  it('upserts an intro start and length together', async () => {
    const { db, calls } = makeFakeDb();
    await patchShowPrefs(db, showKey, { introStartSec: 130, introSec: 85 }, 5);
    expect(calls[0].sql).toMatch(/\(show_key, intro_sec, intro_start_sec, updated_at\)/);
    expect(calls[0].params).toEqual([showKey, 85, 130, 5]);
  });

  it('clears an intro start with null', async () => {
    const { db, calls } = makeFakeDb();
    await patchShowPrefs(db, showKey, { introStartSec: null }, 5);
    expect(calls[0].sql).toMatch(/\(show_key, intro_start_sec, updated_at\)/);
    expect(calls[0].params).toEqual([showKey, null, 5]);
  });

  it.each([
    ['off', '__off__'],
    [null, null],
  ] as const)('stores subtitle %s across the three subtitle columns', async (subtitle, language) => {
    const { db, calls } = makeFakeDb();
    await patchShowPrefs(db, showKey, { subtitle }, 5);
    expect(calls[0].sql).toMatch(/\(show_key, subtitle_language, subtitle_name, subtitle_index, updated_at\)/);
    expect(calls[0].params).toEqual([showKey, language, null, null, 5]);
  });
});

it('increments credits nudges atomically', async () => {
  const { db, calls } = makeFakeDb();
  await incrementCreditsNudges(db, showKey, 5);
  expect(calls).toHaveLength(1);
  expect(calls[0].sql).toContain('credits_nudges = credits_nudges + 1');
  expect(calls[0].params).toEqual([showKey, 5]);
});

it('deletes preferences for the given show key', async () => {
  const { db, calls } = makeFakeDb();
  await clearShowPrefs(db, showKey);
  expect(calls).toEqual([
    { sql: 'DELETE FROM show_prefs WHERE show_key = ?', params: [showKey] },
  ]);
});
