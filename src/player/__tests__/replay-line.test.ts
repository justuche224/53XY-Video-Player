import {
  REPLAY_IDLE,
  endReplay,
  pickReplaySource,
  pressReplay,
  tickReplay,
  type ReplayState,
  type ReplayTrack,
} from '../replay-line';

const en: ReplayTrack = { id: 'en', language: 'en', name: 'English' };
const fr: ReplayTrack = { id: 'fr', language: 'fr', name: 'Francais' };
const ja: ReplayTrack = { id: 'ja', language: 'ja', name: 'Japanese' };
const tracks = [fr, ja, en];

describe('pickReplaySource', () => {
  const base = { tracks, showSubtitle: null, deviceLanguage: 'en-US', sidecarUri: 'file:///a.srt' };

  test('show-memory track wins', () => {
    expect(
      pickReplaySource({ ...base, showSubtitle: { language: 'ja', name: null, index: null } }),
    ).toEqual({ kind: 'embedded', trackId: 'ja' });
  });

  test("'off' in show memory is skipped", () => {
    expect(pickReplaySource({ ...base, showSubtitle: 'off' })).toEqual({ kind: 'embedded', trackId: 'en' });
  });

  test('a show-memory entry that matches nothing falls through', () => {
    expect(
      pickReplaySource({ ...base, showSubtitle: { language: 'de', name: null, index: null } }),
    ).toEqual({ kind: 'embedded', trackId: 'en' });
  });

  test('device-language track next, first two letters, case-insensitive', () => {
    expect(pickReplaySource({ ...base, deviceLanguage: 'JA_jp' })).toEqual({ kind: 'embedded', trackId: 'ja' });
    expect(pickReplaySource({ ...base, tracks: [fr, { id: 'x', language: 'EN-gb', name: null }] })).toEqual({
      kind: 'embedded',
      trackId: 'x',
    });
  });

  test('a track with no language never matches the device language', () => {
    const none: ReplayTrack = { id: 'none', language: null, name: null };
    expect(pickReplaySource({ ...base, tracks: [none, fr], deviceLanguage: 'en' })).toEqual({
      kind: 'embedded',
      trackId: 'none',
    });
  });

  test('first embedded track next', () => {
    expect(pickReplaySource({ ...base, deviceLanguage: 'de' })).toEqual({ kind: 'embedded', trackId: 'fr' });
  });

  test('sidecar last', () => {
    expect(pickReplaySource({ ...base, tracks: [] })).toEqual({ kind: 'external', uri: 'file:///a.srt' });
  });

  test('nothing gives null', () => {
    expect(pickReplaySource({ ...base, tracks: [], sidecarUri: null })).toBeNull();
  });
});

const source = { kind: 'embedded', trackId: 'en' } as const;
const active = (untilSec: number): ReplayState => ({ kind: 'active', untilSec, source });

describe('pressReplay', () => {
  test('idle, subtitles showing: seek back 10, nothing else', () => {
    expect(pressReplay(REPLAY_IDLE, { positionSec: 50, subtitlesShowing: true, source })).toEqual({
      state: REPLAY_IDLE,
      seekToSec: 40,
      enable: null,
      toast: null,
    });
  });

  test('idle, subtitles off, source given: goes active', () => {
    expect(pressReplay(REPLAY_IDLE, { positionSec: 50, subtitlesShowing: false, source })).toEqual({
      state: { kind: 'active', untilSec: 51, source },
      seekToSec: 40,
      enable: source,
      toast: 'on',
    });
  });

  test('idle, subtitles off, no source: none-available', () => {
    expect(pressReplay(REPLAY_IDLE, { positionSec: 50, subtitlesShowing: false, source: null })).toEqual({
      state: REPLAY_IDLE,
      seekToSec: 40,
      enable: null,
      toast: 'none-available',
    });
  });

  test('position 4 seeks to 0', () => {
    expect(pressReplay(REPLAY_IDLE, { positionSec: 4, subtitlesShowing: true, source }).seekToSec).toBe(0);
  });

  test('while active: seek back, untilSec unchanged', () => {
    const state = active(51);
    expect(pressReplay(state, { positionSec: 42, subtitlesShowing: true, source })).toEqual({
      state,
      seekToSec: 32,
      enable: null,
      toast: null,
    });
  });
});

describe('tickReplay', () => {
  test('below untilSec: unchanged', () => {
    const state = active(51);
    expect(tickReplay(state, 50.9)).toEqual({ state, disable: null });
  });

  test('at or above untilSec: idle and disables the source', () => {
    expect(tickReplay(active(51), 51)).toEqual({ state: REPLAY_IDLE, disable: source });
    expect(tickReplay(active(51), 60)).toEqual({ state: REPLAY_IDLE, disable: source });
  });

  test('idle: unchanged', () => {
    expect(tickReplay(REPLAY_IDLE, 100)).toEqual({ state: REPLAY_IDLE, disable: null });
  });
});

describe('endReplay', () => {
  test("'user-subtitle' goes idle without disabling", () => {
    expect(endReplay(active(51), 'user-subtitle')).toEqual({ state: REPLAY_IDLE, disable: null });
  });

  test.each(['seek', 'video-change'] as const)("'%s' goes idle and disables the source", (reason) => {
    expect(endReplay(active(51), reason)).toEqual({ state: REPLAY_IDLE, disable: source });
  });

  test('idle: unchanged', () => {
    expect(endReplay(REPLAY_IDLE, 'seek')).toEqual({ state: REPLAY_IDLE, disable: null });
  });
});
