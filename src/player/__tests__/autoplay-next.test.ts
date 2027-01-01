import { shouldAutoplayNext, AUTOPLAY_COUNTDOWN_SEC, shouldAdvanceInPiP } from '../autoplay-next';

describe('shouldAutoplayNext', () => {
  it('counts down only with a neighbor, setting on, and no end-of-video sleep timer', () => {
    expect(shouldAutoplayNext(true, true, false)).toBe(true);
  });
  it('never fires without a next neighbor', () => {
    expect(shouldAutoplayNext(false, true, false)).toBe(false);
  });
  it('never fires when the setting is off', () => {
    expect(shouldAutoplayNext(true, false, false)).toBe(false);
  });
  it('sleep timer end-of-video suppresses autoplay', () => {
    expect(shouldAutoplayNext(true, true, true)).toBe(false);
  });
  it('countdown length is 5s per spec', () => {
    expect(AUTOPLAY_COUNTDOWN_SEC).toBe(5);
  });
});

describe('shouldAdvanceInPiP', () => {
  const now = 1_000_000;
  const base = { hasNext: true, enabled: true, sleepTimer: null, abLoopActive: false, nowMs: now };

  it('moves on when autoplay is on and something follows', () => {
    expect(shouldAdvanceInPiP(base)).toBe(true);
    expect(shouldAdvanceInPiP({ ...base, hasNext: false })).toBe(false);
    expect(shouldAdvanceInPiP({ ...base, enabled: false })).toBe(false);
  });

  it('stops for a sleep timer that has run out, not for one still going', () => {
    expect(shouldAdvanceInPiP({ ...base, sleepTimer: { kind: 'minutes', endAtMs: now + 60_000 } })).toBe(true);
    expect(shouldAdvanceInPiP({ ...base, sleepTimer: { kind: 'minutes', endAtMs: now } })).toBe(false);
    expect(shouldAdvanceInPiP({ ...base, sleepTimer: { kind: 'endOfVideo' } })).toBe(false);
  });

  it('stays on a video with an A–B loop', () => {
    expect(shouldAdvanceInPiP({ ...base, abLoopActive: true })).toBe(false);
  });
});
