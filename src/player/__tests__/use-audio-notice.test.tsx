import { act, renderHook } from '@testing-library/react-native';

import type { AudioTrackInfo } from '@/player/audio-support';
import { AUDIO_NOTICE_WAIT_MS, useAudioNotice } from '@/player/use-audio-notice';

const dts = (extra: Partial<AudioTrackInfo> = {}): AudioTrackInfo => ({
  id: 'dts', label: 'Japanese', language: 'ja', codec: 'audio/vnd.dts', isSupported: false, isDefault: true, ...extra,
});
const en = (extra: Partial<AudioTrackInfo> = {}): AudioTrackInfo => ({
  id: 'en', label: 'English', language: 'en', codec: 'audio/mp4a-latm', isSupported: true, ...extra,
});
const fr = (extra: Partial<AudioTrackInfo> = {}): AudioTrackInfo => ({
  id: 'fr', label: 'French', language: 'fr', codec: 'audio/mp4a-latm', isSupported: true, ...extra,
});

const FALLBACK_EN = "DTS audio isn't supported on this device — playing English (AAC)";
const NONE_DTS = "This video's audio (DTS) can't be played on this device";

type Props = {
  audioTracks: AudioTrackInfo[];
  activeAudioId: string | null;
  videoId: string;
  getPlayingId: () => string | null | undefined;
};

async function setup(initial: Partial<Props> = {}) {
  const getPlayingId = jest.fn<string | null | undefined, []>(() => null);
  const initialProps: Props = { audioTracks: [], activeAudioId: null, videoId: 'v1', getPlayingId, ...initial };
  const hook = await renderHook((props: Props) => useAudioNotice(props), { initialProps });
  let props = initialProps;
  const rerender = async (next: Partial<Props>) => {
    props = { ...props, ...next };
    await hook.rerender(props);
  };
  return { ...hook, rerender, getPlayingId };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('says nothing until the track list arrives, and nothing for a supported lead track', async () => {
  const { result, rerender } = await setup();
  expect(result.current.banner).toBeNull();
  expect(result.current.pendingToast).toBeNull();
  await rerender({ audioTracks: [en({ isDefault: true }), dts({ isDefault: false })] });
  await act(async () => { jest.advanceTimersByTime(AUDIO_NOTICE_WAIT_MS * 2); });
  expect(result.current.banner).toBeNull();
  expect(result.current.pendingToast).toBeNull();
});

it('decides a none result from the list alone, with no wait', async () => {
  const { result, rerender, getPlayingId } = await setup();
  await rerender({ audioTracks: [dts()] });
  expect(result.current.banner).toBe(NONE_DTS);
  expect(result.current.pendingToast).toBeNull();
  expect(getPlayingId).not.toHaveBeenCalled();
});

it('dismissing the banner hides it', async () => {
  const { result, rerender } = await setup();
  await rerender({ audioTracks: [dts()] });
  await act(async () => { result.current.dismissBanner(); });
  expect(result.current.banner).toBeNull();
});

it('shows the banner only while the live list still has no playable track', async () => {
  const { result, rerender } = await setup();
  await rerender({ audioTracks: [dts()] });
  expect(result.current.banner).toBe(NONE_DTS);
  // An output that can decode DTS was connected: the same track is now playable.
  await rerender({ audioTracks: [dts({ isSupported: true })] });
  expect(result.current.banner).toBeNull();
});

it('names the reported playing track straight away', async () => {
  const { result, rerender } = await setup();
  await rerender({ audioTracks: [dts(), fr(), en()], activeAudioId: 'en' });
  expect(result.current.pendingToast).toBe(FALLBACK_EN);
});

it('waits for the playing track, then decides with what is known (timer path)', async () => {
  const { result, rerender, getPlayingId } = await setup();
  await rerender({ audioTracks: [dts(), fr(), en({ isSelected: true })] });
  expect(result.current.pendingToast).toBeNull();
  await act(async () => { jest.advanceTimersByTime(AUDIO_NOTICE_WAIT_MS - 1); });
  expect(result.current.pendingToast).toBeNull();
  await act(async () => { jest.advanceTimersByTime(1); });
  expect(getPlayingId).toHaveBeenCalled();
  expect(result.current.pendingToast).toBe(FALLBACK_EN);
});

it('the timer decides with the latest list (a restore that lands during the wait is named)', async () => {
  const { result, rerender } = await setup();
  await rerender({ audioTracks: [dts(), fr({ isSelected: true }), en()] });
  await act(async () => { jest.advanceTimersByTime(AUDIO_NOTICE_WAIT_MS / 2); });
  await rerender({ audioTracks: [dts(), fr(), en({ isSelected: true })] });
  await act(async () => { jest.advanceTimersByTime(AUDIO_NOTICE_WAIT_MS / 2); });
  expect(result.current.pendingToast).toBe(FALLBACK_EN);
});

it('decides once per video: a repeated track-list event does not fire again', async () => {
  const { result, rerender } = await setup();
  await rerender({ audioTracks: [dts(), en()], activeAudioId: 'en' });
  expect(result.current.pendingToast).toBe(FALLBACK_EN);
  await act(async () => { result.current.clearPendingToast(); });
  expect(result.current.pendingToast).toBeNull();
  await rerender({ audioTracks: [dts(), en()] });
  await rerender({ audioTracks: [dts(), en(), fr()], activeAudioId: 'fr' });
  await act(async () => { jest.advanceTimersByTime(AUDIO_NOTICE_WAIT_MS * 2); });
  expect(result.current.pendingToast).toBeNull();
});

it('a video change clears the banner and the pending toast and cancels the timer', async () => {
  const { result, rerender, getPlayingId } = await setup();
  await rerender({ audioTracks: [dts()] });
  expect(result.current.banner).toBe(NONE_DTS);
  await rerender({ videoId: 'v2', audioTracks: [] });
  expect(result.current.banner).toBeNull();

  await rerender({ audioTracks: [dts(), en()], activeAudioId: 'en' });
  expect(result.current.pendingToast).toBe(FALLBACK_EN);
  await rerender({ videoId: 'v3', audioTracks: [], activeAudioId: null });
  expect(result.current.pendingToast).toBeNull();

  await rerender({ audioTracks: [dts(), en()] });
  // The effect read the getter once before starting the wait; only the timer
  // could call it again.
  getPlayingId.mockClear();
  await rerender({ videoId: 'v4', audioTracks: [] });
  await act(async () => { jest.advanceTimersByTime(AUDIO_NOTICE_WAIT_MS * 2); });
  expect(getPlayingId).not.toHaveBeenCalled();
  expect(result.current.pendingToast).toBeNull();
  expect(result.current.banner).toBeNull();
});

it('a new video is decided afresh', async () => {
  const { result, rerender } = await setup();
  await rerender({ audioTracks: [dts(), en()], activeAudioId: 'en' });
  await act(async () => { result.current.clearPendingToast(); });
  await rerender({ videoId: 'v2', audioTracks: [], activeAudioId: null });
  await rerender({ audioTracks: [dts()] });
  expect(result.current.banner).toBe(NONE_DTS);
});

it('no notice when no track carries the support flag (unpatched build)', async () => {
  const { result, rerender } = await setup();
  await rerender({
    audioTracks: [
      { id: 'a', label: 'Japanese', language: 'ja', isDefault: true },
      { id: 'b', label: 'English', language: 'en' },
    ],
  });
  await act(async () => { jest.advanceTimersByTime(AUDIO_NOTICE_WAIT_MS * 2); });
  expect(result.current.banner).toBeNull();
  expect(result.current.pendingToast).toBeNull();
});
