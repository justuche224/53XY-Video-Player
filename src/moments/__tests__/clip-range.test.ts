import { CLIP_LENGTH_OPTIONS, computeClipRange } from '../clip-range';

describe('CLIP_LENGTH_OPTIONS', () => {
  it('exposes 5, 10, and 15 second options', () => {
    expect(CLIP_LENGTH_OPTIONS).toEqual([5, 10, 15]);
  });
});

describe('computeClipRange', () => {
  it('centers the clip around positionMs in the middle of a video', () => {
    expect(computeClipRange(30_000, 120_000, 10)).toEqual({
      startMs: 25_000,
      endMs: 35_000,
    });
    expect(computeClipRange(30_000, 120_000, 5)).toEqual({
      startMs: 27_500,
      endMs: 32_500,
    });
  });

  it('shifts window forward when near the start to preserve full length', () => {
    expect(computeClipRange(2_000, 120_000, 10)).toEqual({
      startMs: 0,
      endMs: 10_000,
    });
    expect(computeClipRange(0, 60_000, 15)).toEqual({
      startMs: 0,
      endMs: 15_000,
    });
  });

  it('shifts window backward when near the end to preserve full length', () => {
    expect(computeClipRange(118_000, 120_000, 10)).toEqual({
      startMs: 110_000,
      endMs: 120_000,
    });
    expect(computeClipRange(120_000, 120_000, 5)).toEqual({
      startMs: 115_000,
      endMs: 120_000,
    });
  });

  it('clamps to [0, durationMs] when video is shorter than requested length', () => {
    expect(computeClipRange(3_000, 6_000, 10)).toEqual({
      startMs: 0,
      endMs: 6_000,
    });
    expect(computeClipRange(5_000, 5_000, 5)).toEqual({
      startMs: 0,
      endMs: 5_000,
    });
  });

  it('handles null durationMs by clamping only the start at 0', () => {
    expect(computeClipRange(30_000, null, 10)).toEqual({
      startMs: 25_000,
      endMs: 35_000,
    });
    expect(computeClipRange(2_000, null, 10)).toEqual({
      startMs: 0,
      endMs: 10_000,
    });
  });

  it('clamps when positionMs exceeds durationMs', () => {
    expect(computeClipRange(150_000, 120_000, 10)).toEqual({
      startMs: 110_000,
      endMs: 120_000,
    });
  });

  it('treats a sub-millisecond durationMs (rounds to 0) as unknown duration', () => {
    expect(computeClipRange(30_000, 0.4, 10)).toEqual({
      startMs: 25_000,
      endMs: 35_000,
    });
  });

  it('treats a non-finite lengthSec as a zero-length clip instead of NaN', () => {
    expect(computeClipRange(30_000, 120_000, Number.NaN)).toEqual({
      startMs: 30_000,
      endMs: 30_000,
    });
  });
});
