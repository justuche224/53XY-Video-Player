import { findNearestCueIndex, searchCues } from '../search-cues';
import type { Cue } from '../types';

const CUES: Cue[] = [
  { startMs: 1000, endMs: 2500, text: 'Hello there.' },
  { startMs: 4000, endMs: 6000, text: 'General Kenobi!\nYou are a bold one.' },
  { startMs: 9000, endMs: 11000, text: 'HELLO again, friend.' },
];

describe('searchCues', () => {
  it('returns an empty array when cues is empty', () => {
    expect(searchCues([], 'hello', 0)).toEqual([]);
    expect(searchCues([], '', 0)).toEqual([]);
  });

  it('returns all cues for an empty or whitespace-only query', () => {
    const emptyQuery = searchCues(CUES, '', 0);
    expect(emptyQuery).toHaveLength(3);
    expect(emptyQuery.map((h) => h.index)).toEqual([0, 1, 2]);
    expect(emptyQuery.map((h) => h.displayStartMs)).toEqual([1000, 4000, 9000]);

    const whitespaceQuery = searchCues(CUES, '   \t\n ', 0);
    expect(whitespaceQuery).toEqual(emptyQuery);
  });

  it('matches case-insensitively and preserves original cue indices', () => {
    const hits = searchCues(CUES, 'hello', 0);
    expect(hits.map((h) => h.index)).toEqual([0, 2]);
    expect(hits.map((h) => h.cue.text)).toEqual(['Hello there.', 'HELLO again, friend.']);
  });

  it('trims leading and trailing whitespace on the query', () => {
    const hits = searchCues(CUES, '  kenobi  ', 0);
    expect(hits).toHaveLength(1);
    expect(hits[0].index).toBe(1);
    expect(hits[0].displayStartMs).toBe(4000);
  });

  it('matches across multiline cue text', () => {
    const hits = searchCues(CUES, 'bold one', 0);
    expect(hits.map((h) => h.index)).toEqual([1]);
  });

  it('returns an empty array when nothing matches', () => {
    expect(searchCues(CUES, 'nonexistent', 0)).toEqual([]);
  });

  it('applies positive delayMs to displayStartMs', () => {
    const hits = searchCues(CUES, '', 1500);
    expect(hits.map((h) => h.displayStartMs)).toEqual([2500, 5500, 10500]);
  });

  it('applies negative delayMs and clamps displayStartMs to 0', () => {
    const hits = searchCues(CUES, '', -2500);
    expect(hits.map((h) => h.displayStartMs)).toEqual([0, 1500, 6500]);
  });
});

describe('findNearestCueIndex', () => {
  it('returns -1 when cues is empty', () => {
    expect(findNearestCueIndex([], 5000, 0)).toBe(-1);
  });

  it('returns 0 when position is before the first cue', () => {
    expect(findNearestCueIndex(CUES, 0, 0)).toBe(0);
    expect(findNearestCueIndex(CUES, 999, 0)).toBe(0);
  });

  it('returns the active cue index at startMs and within the cue', () => {
    expect(findNearestCueIndex(CUES, 1000, 0)).toBe(0);
    expect(findNearestCueIndex(CUES, 1500, 0)).toBe(0);
    expect(findNearestCueIndex(CUES, 4000, 0)).toBe(1);
    expect(findNearestCueIndex(CUES, 5999, 0)).toBe(1);
  });

  it('returns the last cue starting at or before positionMs in gaps', () => {
    expect(findNearestCueIndex(CUES, 2500, 0)).toBe(0);
    expect(findNearestCueIndex(CUES, 3999, 0)).toBe(0);
    expect(findNearestCueIndex(CUES, 7500, 0)).toBe(1);
  });

  it('returns the last cue index after the final cue', () => {
    expect(findNearestCueIndex(CUES, 20000, 0)).toBe(2);
  });

  it('accounts for positive delayMs (subtitles appear later)', () => {
    // At position 5000 with +1000ms delay, lookup time is 4000 -> cue 1.
    expect(findNearestCueIndex(CUES, 5000, 1000)).toBe(1);
    // At position 4500 with +1000ms delay, lookup time is 3500 -> cue 0.
    expect(findNearestCueIndex(CUES, 4500, 1000)).toBe(0);
    // Large positive delay pushes lookup before first cue -> 0.
    expect(findNearestCueIndex(CUES, 1500, 5000)).toBe(0);
  });

  it('accounts for negative delayMs (subtitles appear earlier)', () => {
    // At position 3000 with -1000ms delay, lookup time is 4000 -> cue 1.
    expect(findNearestCueIndex(CUES, 3000, -1000)).toBe(1);
  });

  it('returns an earlier overlapping cue if it is still active', () => {
    const overlapping: Cue[] = [
      { startMs: 1000, endMs: 9000, text: 'Persistent sign' },
      { startMs: 2000, endMs: 3000, text: 'Brief line' },
    ];
    // At 2500ms, both are active; the most recently started active cue is 1.
    expect(findNearestCueIndex(overlapping, 2500, 0)).toBe(1);
    // At 5000ms, cue 1 has ended but cue 0 is still active.
    expect(findNearestCueIndex(overlapping, 5000, 0)).toBe(0);
  });
});
