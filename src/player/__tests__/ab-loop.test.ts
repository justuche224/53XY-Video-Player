import { abLoopFractions, advanceAbLoop, loopBackTarget, type AbLoopState } from '../ab-loop';

const off = { kind: 'off' } as const;
const aSet = { kind: 'a-set', aSec: 10 } as const;
const active = { kind: 'active', aSec: 10, bSec: 20 } as const;

describe('advanceAbLoop', () => {
  it('records A from the current playback position', () => {
    expect(advanceAbLoop(off, 10)).toEqual(aSet);
  });

  it('clamps a negative first position to zero', () => {
    expect(advanceAbLoop(off, -2)).toEqual({ kind: 'a-set', aSec: 0 });
  });

  it('sets B and clears the loop on the next press', () => {
    const loop = advanceAbLoop(aSet, 20);
    expect(loop).toEqual(active);
    expect(advanceAbLoop(loop, 15)).toEqual(off);
  });

  it('orders the points when the second position is earlier', () => {
    expect(advanceAbLoop(aSet, 2)).toEqual({ kind: 'active', aSec: 2, bSec: 10 });
  });

  it.each([9.75, 10, 10.25])('clears when the second position is %s', (positionSec) => {
    expect(advanceAbLoop(aSet, positionSec)).toEqual(off);
  });

  it.each([9.5, 10.5])('accepts a span of exactly half a second at %s', (positionSec) => {
    expect(advanceAbLoop(aSet, positionSec)).toEqual({
      kind: 'active',
      aSec: Math.min(10, positionSec),
      bSec: Math.max(10, positionSec),
    });
  });
});

describe('loopBackTarget', () => {
  it('waits until B is reached', () => {
    expect(loopBackTarget(active, 19.99)).toBeNull();
  });

  it.each([20, 21])('returns A at position %s', (positionSec) => {
    expect(loopBackTarget(active, positionSec)).toBe(10);
  });

  it('can return the very start of the video', () => {
    expect(loopBackTarget({ ...active, aSec: 0 }, 20)).toBe(0);
  });

  it.each<AbLoopState>([off, aSet])('ignores an incomplete loop (%j)', (state) => {
    expect(loopBackTarget(state, 30)).toBeNull();
  });
});

describe('abLoopFractions', () => {
  it('hides the range when off', () => {
    expect(abLoopFractions(off, 40)).toBeNull();
  });

  it.each([0, -1, NaN, Infinity])('hides the range for duration %s', (durationSec) => {
    expect(abLoopFractions(active, durationSec)).toBeNull();
  });

  it('shows only A while waiting for B', () => {
    expect(abLoopFractions(aSet, 40)).toEqual({ start: 0.25, end: null });
  });

  it('returns both fractions when active', () => {
    expect(abLoopFractions(active, 40)).toEqual({ start: 0.25, end: 0.5 });
  });

  it('clamps both fractions to the track', () => {
    expect(abLoopFractions({ kind: 'active', aSec: -1, bSec: 41 }, 40)).toEqual({
      start: 0,
      end: 1,
    });
    expect(abLoopFractions(aSet, 5)).toEqual({ start: 1, end: null });
  });
});
