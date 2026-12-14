import type { SQLiteDatabase } from 'expo-sqlite';

import { getProgressForVideo, getProgressMap } from '../progress-repo';
import { computeProgressPercent, isCompleted } from '../progress';

describe('computeProgressPercent', () => {
  it('returns the fraction watched', () => {
    expect(computeProgressPercent(30_000, 120_000)).toBeCloseTo(0.25);
  });
  it('clamps to [0,1] and handles missing duration', () => {
    expect(computeProgressPercent(-5, 100)).toBe(0);
    expect(computeProgressPercent(200, 100)).toBe(1);
    expect(computeProgressPercent(50, 0)).toBe(0);
    expect(computeProgressPercent(50, null)).toBe(0);
  });
});

describe('isCompleted', () => {
  it('is true at/above the threshold', () => {
    expect(isCompleted(0.96)).toBe(true);
    expect(isCompleted(0.5)).toBe(false);
    expect(isCompleted(0.8, 0.8)).toBe(true);
  });
});

describe('progress reads', () => {
  const firstRow = { video_id: 'a', position_ms: 500, percent: 0.25, completed: 0, last_played_at: 123 };
  const secondRow = { video_id: 'b', position_ms: 2000, percent: 1, completed: 1, last_played_at: 456 };

  it('returns the last-played timestamp for each entry in the map', async () => {
    const getAllAsync = jest.fn(async () => [firstRow, secondRow]);
    const db = { getAllAsync } as unknown as SQLiteDatabase;

    expect(await getProgressMap(db)).toEqual(new Map([
      ['a', { positionMs: 500, percent: 0.25, completed: false, lastPlayedAt: 123 }],
      ['b', { positionMs: 2000, percent: 1, completed: true, lastPlayedAt: 456 }],
    ]));
    expect(getAllAsync).toHaveBeenCalledWith(expect.stringContaining('last_played_at'));
  });

  it('returns the last-played timestamp for a single video', async () => {
    const getFirstAsync = jest.fn(async () => firstRow);
    const db = { getFirstAsync } as unknown as SQLiteDatabase;

    expect(await getProgressForVideo(db, 'a')).toEqual({
      positionMs: 500, percent: 0.25, completed: false, lastPlayedAt: 123,
    });
    expect(getFirstAsync).toHaveBeenCalledWith(expect.stringContaining('last_played_at'), ['a']);
  });
});
