import {
  canReverseTransition,
  clearPlayerTransition,
  computeMorphTransform,
  computePlayerTargetRect,
  peekPlayerTransition,
  resolveVideoAspectRatio,
  stashPlayerTransition,
  type PlayerTransitionPayload,
} from '../player-transition';

describe('computePlayerTargetRect', () => {
  it('letterboxes a 16:9 video vertically inside a portrait phone viewport', () => {
    const rect = computePlayerTargetRect(400, 800, 16 / 9);
    expect(rect.x).toBe(0);
    expect(rect.width).toBe(400);
    expect(rect.height).toBeCloseTo(225, 2);
    expect(rect.y).toBeCloseTo((800 - 225) / 2, 2);
  });

  it('pillarboxes a 4:3 video horizontally inside a landscape viewport', () => {
    const rect = computePlayerTargetRect(800, 400, 4 / 3);
    expect(rect.y).toBe(0);
    expect(rect.height).toBe(400);
    expect(rect.width).toBeCloseTo(533.33, 1);
    expect(rect.x).toBeCloseTo((800 - 533.33) / 2, 1);
  });

  it('falls back to 16:9 when aspect ratio is missing or invalid', () => {
    expect(computePlayerTargetRect(400, 800, null)).toEqual(computePlayerTargetRect(400, 800, 16 / 9));
    expect(computePlayerTargetRect(400, 800, 0)).toEqual(computePlayerTargetRect(400, 800, 16 / 9));
    expect(computePlayerTargetRect(400, 800, Number.NaN)).toEqual(computePlayerTargetRect(400, 800, 16 / 9));
  });
});

describe('computeMorphTransform', () => {
  const src = { x: 16, y: 500, width: 112, height: 63 };
  const dst = { x: 0, y: 342, width: 412, height: 231.75 };

  it('aligns visual bounds with sourceRect at progress = 0 and keeps isotropic cover scale', () => {
    const t = computeMorphTransform(src, dst, 16, 0);
    const visualCx = dst.x + dst.width / 2 + t.translateX;
    const visualCy = dst.y + dst.height / 2 + t.translateY;
    expect(visualCx).toBeCloseTo(src.x + src.width / 2, 2);
    expect(visualCy).toBeCloseTo(src.y + src.height / 2, 2);
    expect(dst.width * t.scaleX).toBeCloseTo(src.width, 2);
    expect(dst.height * t.scaleY).toBeCloseTo(src.height, 2);
    // Combined inner + outer scale is isotropic (no image squashing).
    expect(t.scaleX * t.innerScaleX).toBeCloseTo(t.scaleY * t.innerScaleY, 4);
  });

  it('reaches identity transform with zero corner radius at progress = 1', () => {
    const t = computeMorphTransform(src, dst, 16, 1);
    expect(t.translateX).toBeCloseTo(0, 4);
    expect(t.translateY).toBeCloseTo(0, 4);
    expect(t.scaleX).toBeCloseTo(1, 4);
    expect(t.scaleY).toBeCloseTo(1, 4);
    expect(t.innerScaleX).toBeCloseTo(1, 4);
    expect(t.innerScaleY).toBeCloseTo(1, 4);
    expect(t.borderRadius).toBeCloseTo(0, 4);
  });

  it('counter-scales mismatched aspect ratios (e.g. tall hero banner into 16:9 frame) without distortion', () => {
    const hero = { x: 0, y: 0, width: 412, height: 360 };
    const t = computeMorphTransform(hero, dst, 0, 0);
    expect(dst.width * t.scaleX).toBeCloseTo(hero.width, 2);
    expect(dst.height * t.scaleY).toBeCloseTo(hero.height, 2);
    expect(t.scaleX * t.innerScaleX).toBeCloseTo(t.scaleY * t.innerScaleY, 4);
    expect(t.innerScaleX).toBeGreaterThan(1);
    expect(t.innerScaleY).toBeCloseTo(1, 4);
  });
});

describe('resolveVideoAspectRatio', () => {
  it('prefers video dimensions when available, else falls back to source rect, else 16:9', () => {
    expect(resolveVideoAspectRatio({ width: 1920, height: 1080 })).toBeCloseTo(16 / 9, 4);
    expect(resolveVideoAspectRatio({ width: null, height: null }, { x: 0, y: 0, width: 160, height: 100 })).toBe(1.6);
    expect(resolveVideoAspectRatio({})).toBeCloseTo(16 / 9, 4);
  });
});

describe('canReverseTransition', () => {
  const payload: PlayerTransitionPayload = {
    videoId: 'v1',
    thumbUri: 'file:///thumb.jpg',
    sourceRect: { x: 16, y: 200, width: 180, height: 112 },
    sourceRadius: 16,
    aspectRatio: 16 / 9,
    originWindow: { width: 412, height: 915 },
  };

  it('allows reverse morph when video and orientation match within edge-to-edge bar tolerance', () => {
    expect(canReverseTransition(payload, { width: 412, height: 915 }, 'v1')).toBe(true);
    expect(canReverseTransition(payload, { width: 412, height: 1030 }, 'v1')).toBe(true);
  });

  it('rejects reverse morph when user skipped to another episode or rotated the device', () => {
    expect(canReverseTransition(payload, { width: 412, height: 915 }, 'v2')).toBe(false);
    expect(canReverseTransition(payload, { width: 915, height: 412 }, 'v1')).toBe(false);
    expect(canReverseTransition(null, { width: 412, height: 915 }, 'v1')).toBe(false);
  });
});

describe('transition stash', () => {
  afterEach(() => clearPlayerTransition());

  it('stores, peeks by videoId, and clears only matching expected payload', () => {
    const first: PlayerTransitionPayload = {
      videoId: 'v1',
      thumbUri: 'file:///t1.jpg',
      sourceRect: { x: 0, y: 0, width: 100, height: 60 },
      sourceRadius: 16,
      aspectRatio: 16 / 9,
      originWindow: { width: 400, height: 800 },
    };
    const second: PlayerTransitionPayload = { ...first, videoId: 'v2', thumbUri: 'file:///t2.jpg' };

    stashPlayerTransition(first);
    expect(peekPlayerTransition('v1')).toEqual(first);
    expect(peekPlayerTransition('other')).toBeNull();

    // A stale player unmounting after a newer tap must not wipe the newer stash.
    stashPlayerTransition(second);
    clearPlayerTransition(first);
    expect(peekPlayerTransition('v2')).toEqual(second);

    clearPlayerTransition(second);
    expect(peekPlayerTransition('v2')).toBeNull();
  });
});
