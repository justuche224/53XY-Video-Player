import {
  canReverseTransition,
  clearPlayerTransition,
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

  it('allows reverse morph when video and orientation match within bar-inset tolerance', () => {
    expect(canReverseTransition(payload, { width: 412, height: 915 }, 'v1')).toBe(true);
    expect(canReverseTransition(payload, { width: 412, height: 950 }, 'v1')).toBe(true);
  });

  it('rejects reverse morph when user skipped to another episode or rotated the device', () => {
    expect(canReverseTransition(payload, { width: 412, height: 915 }, 'v2')).toBe(false);
    expect(canReverseTransition(payload, { width: 915, height: 412 }, 'v1')).toBe(false);
    expect(canReverseTransition(null, { width: 412, height: 915 }, 'v1')).toBe(false);
  });
});

describe('transition stash', () => {
  afterEach(() => clearPlayerTransition());

  it('stores, peeks by videoId, and clears the handoff payload', () => {
    const payload: PlayerTransitionPayload = {
      videoId: 'v1',
      thumbUri: 'file:///t.jpg',
      sourceRect: { x: 0, y: 0, width: 100, height: 60 },
      sourceRadius: 16,
      aspectRatio: 16 / 9,
      originWindow: { width: 400, height: 800 },
    };
    stashPlayerTransition(payload);
    expect(peekPlayerTransition('v1')).toEqual(payload);
    expect(peekPlayerTransition('other')).toBeNull();
    clearPlayerTransition();
    expect(peekPlayerTransition('v1')).toBeNull();
  });
});
