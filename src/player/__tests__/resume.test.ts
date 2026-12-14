import { positionToStoreSec, resumeRewindMs, resumeTargetMs, shouldResume } from '../resume';
describe('shouldResume', () => {
  it('resumes mid-video past the 5s floor', () => {
    expect(shouldResume(30_000, 0.25)).toBe(true);
  });
  it('does not resume within the first 5s', () => {
    expect(shouldResume(4_000, 0.01)).toBe(false);
  });
  it('does not resume a finished video', () => {
    expect(shouldResume(600_000, 0.98)).toBe(false);
  });
});

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
it.each([
  [0, 0], [2 * MIN - 1, 0], [2 * MIN, 3000], [HOUR - 1, 3000], [HOUR, 10_000],
  [DAY - 1, 10_000], [DAY, 20_000], [7 * DAY - 1, 20_000], [7 * DAY, 30_000], [400 * DAY, 30_000],
])('resumeRewindMs(%i) = %i', (away, want) => expect(resumeRewindMs(away)).toBe(want));
it.each([-1, NaN, Infinity])('unknown time away (%p) rewinds 0', (a) => expect(resumeRewindMs(a)).toBe(0));
it('subtracts the rewind', () => expect(resumeTargetMs(600_000, HOUR, true)).toBe(590_000));
it('clamps at 0', () => expect(resumeTargetMs(8_000, 7 * DAY, true)).toBe(0));
it('disabled returns the saved position', () => expect(resumeTargetMs(600_000, 7 * DAY, false)).toBe(600_000));
it('within 2 minutes returns the saved position', () => expect(resumeTargetMs(600_000, 30_000, true)).toBe(600_000));

describe('positionToStoreSec', () => {
  const gap = { fromSec: 580, savedSec: 600 };
  it('stores the saved position while inside the rewound gap', () => {
    expect(positionToStoreSec(580, gap)).toBe(600);
    expect(positionToStoreSec(590.5, gap)).toBe(600);
  });
  it('stores the real position once playback reaches the saved position', () => {
    expect(positionToStoreSec(600, gap)).toBe(600);
  });
  it('stores the real position past the saved position', () => {
    expect(positionToStoreSec(612, gap)).toBe(612);
  });
  it('stores the real position before the gap (the user went further back)', () => {
    expect(positionToStoreSec(300, gap)).toBe(300);
  });
  it('stores the real position with no gap', () => {
    expect(positionToStoreSec(590, null)).toBe(590);
  });
});
