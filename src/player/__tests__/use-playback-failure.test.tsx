import { act, renderHook } from '@testing-library/react-native';
import type { VideoPlayer } from 'expo-video';

import { usePlaybackFailure } from '../use-playback-failure';

const mockExists = jest.fn(() => true);
jest.mock('expo-file-system', () => ({
  File: class {
    get exists() {
      return mockExists();
    }
  },
}));

type StatusListener = (payload: { status: string; error?: { message: string; code?: string } }) => void;

function fakePlayer(status = 'loading') {
  const listeners = new Set<StatusListener>();
  return {
    player: {
      status,
      addListener: (_event: string, listener: StatusListener) => {
        listeners.add(listener);
        return { remove: () => listeners.delete(listener) };
      },
    } as unknown as VideoPlayer,
    report: (payload: Parameters<StatusListener>[0]) =>
      act(async () => listeners.forEach((listener) => listener(payload))),
  };
}

const uri = 'file:///storage/emulated/0/Movies/a.mkv';
const decodeError = { status: 'error', error: { message: 'x', code: 'ERROR_CODE_DECODING_FAILED' } };

beforeEach(() => mockExists.mockReturnValue(true));

describe('usePlaybackFailure', () => {
  it('reports a failure and clears it once the video loads again', async () => {
    const { player, report } = fakePlayer();
    const { result } = await renderHook(() => usePlaybackFailure(player, uri));
    expect(result.current).toBeNull();
    await report(decodeError);
    expect(result.current).toBe("This phone can't decode this video.");
    await report({ status: 'loading' });
    expect(result.current).toBeNull();
  });

  it('notices a player that failed before it was listening', async () => {
    mockExists.mockReturnValue(false);
    const { player } = fakePlayer('error');
    const { result } = await renderHook(() => usePlaybackFailure(player, uri));
    expect(result.current).toBe('The file was moved or deleted.');
  });

  it("doesn't carry a failure over to the next player", async () => {
    const first = fakePlayer();
    const second = fakePlayer();
    const { result, rerender } = await renderHook(
      ({ player }: { player: VideoPlayer }) => usePlaybackFailure(player, uri),
      { initialProps: { player: first.player } },
    );
    await first.report(decodeError);
    expect(result.current).not.toBeNull();
    await rerender({ player: second.player });
    expect(result.current).toBeNull();
  });
});
