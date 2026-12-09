import type { Moment } from '@/moments/types';
import { adjacentMoment, nearestMomentForScrub } from '../moment-nav';

function makeMoment(id: string, positionSec: number, note: string | null = null): Moment {
  return {
    id,
    videoId: 'v1',
    positionMs: Math.round(positionSec * 1000),
    createdAt: 1_700_000_000_000,
    frameUri: null,
    note,
    title: 'Sample Video',
    episodeLabel: null,
    filename: 'sample.mp4',
    folder: null,
    videoUri: 'file:///sample.mp4',
    durationMs: 600_000,
  };
}

describe('nearestMomentForScrub', () => {
  it('returns null for empty moments list', () => {
    expect(nearestMomentForScrub([], 10, 120)).toBeNull();
  });

  it('uses minimum 2s tolerance on short videos', () => {
    const m = makeMoment('m1', 10, 'Opening line');
    // duration = 60s -> 60 * 0.015 = 0.9s -> clamped to 2s
    expect(nearestMomentForScrub([m], 12, 60)).toBe(m);
    expect(nearestMomentForScrub([m], 8, 60)).toBe(m);
    expect(nearestMomentForScrub([m], 12.1, 60)).toBeNull();
  });

  it('scales tolerance at 1.5% for medium-length videos', () => {
    const m = makeMoment('m1', 100, 'Midpoint');
    // duration = 400s -> 400 * 0.015 = 6s
    expect(nearestMomentForScrub([m], 106, 400)).toBe(m);
    expect(nearestMomentForScrub([m], 94, 400)).toBe(m);
    expect(nearestMomentForScrub([m], 106.1, 400)).toBeNull();
  });

  it('caps tolerance at 10s for long videos', () => {
    const m = makeMoment('m1', 1000, 'Climax');
    // duration = 3600s -> 3600 * 0.015 = 54s -> clamped to 10s
    expect(nearestMomentForScrub([m], 1010, 3600)).toBe(m);
    expect(nearestMomentForScrub([m], 990, 3600)).toBe(m);
    expect(nearestMomentForScrub([m], 1010.1, 3600)).toBeNull();
  });

  it('picks the closest moment when multiple fall within tolerance', () => {
    const m1 = makeMoment('m1', 98);
    const m2 = makeMoment('m2', 101);
    expect(nearestMomentForScrub([m1, m2], 100, 400)).toBe(m2);
    expect(nearestMomentForScrub([m1, m2], 99, 400)).toBe(m1);
  });
});

describe('adjacentMoment', () => {
  const m1 = makeMoment('m1', 10);
  const m2 = makeMoment('m2', 30);
  const m3 = makeMoment('m3', 60);
  // Deliberately unsorted to verify order independence.
  const unsorted = [m3, m1, m2];

  it('returns null for empty moments list', () => {
    expect(adjacentMoment([], 20, 'next')).toBeNull();
    expect(adjacentMoment([], 20, 'prev')).toBeNull();
  });

  it('finds next moment strictly after currentSec + 0.5', () => {
    expect(adjacentMoment(unsorted, 0, 'next')).toBe(m1);
    // At 9.5s, 9.5 + 0.5 = 10.0 is NOT strictly less than m1 (10.0), so skips m1 -> m2
    expect(adjacentMoment(unsorted, 9.5, 'next')).toBe(m2);
    expect(adjacentMoment(unsorted, 9.4, 'next')).toBe(m1);
    expect(adjacentMoment(unsorted, 10, 'next')).toBe(m2);
    expect(adjacentMoment(unsorted, 59.5, 'next')).toBeNull();
    expect(adjacentMoment(unsorted, 60, 'next')).toBeNull();
  });

  it('finds prev moment strictly before currentSec - 1.5', () => {
    expect(adjacentMoment(unsorted, 100, 'prev')).toBe(m3);
    // At 31.5s, 31.5 - 1.5 = 30.0 is NOT strictly greater than m2 (30.0), so skips m2 -> m1
    expect(adjacentMoment(unsorted, 31.5, 'prev')).toBe(m1);
    expect(adjacentMoment(unsorted, 31.6, 'prev')).toBe(m2);
    expect(adjacentMoment(unsorted, 30, 'prev')).toBe(m1);
    expect(adjacentMoment(unsorted, 11.5, 'prev')).toBeNull();
    expect(adjacentMoment(unsorted, 5, 'prev')).toBeNull();
  });
});
