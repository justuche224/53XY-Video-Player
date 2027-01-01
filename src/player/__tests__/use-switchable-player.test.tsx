import { act, renderHook } from '@testing-library/react-native';

import { useSwitchablePlayer } from '../use-switchable-player';

interface FakePlayer {
  createdFrom: string;
  replaced: string[];
  load: () => void;
}

const mockCreated: FakePlayer[] = [];

// Like the real hook: a new player whenever the source's JSON changes.
jest.mock('expo-video', () => {
  const { useMemo } = require('react');
  return {
    useVideoPlayer: (source: { uri: string }) =>
      useMemo(() => {
        const listeners = new Set<() => void>();
        const player = {
          createdFrom: source.uri,
          replaced: [] as string[],
          replace: (next: { uri: string }) => player.replaced.push(next.uri),
          addListener: (_event: string, listener: () => void) => {
            listeners.add(listener);
            return { remove: () => listeners.delete(listener) };
          },
          load: () => listeners.forEach((listener) => listener()),
        };
        mockCreated.push(player);
        return player;
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [JSON.stringify(source)]),
  };
});

const sources = Object.fromEntries(['a', 'b', 'c'].map((uri) => [uri, { uri }]));

async function open(uri: string) {
  const hook = await renderHook(({ uri: current }: { uri: string }) => useSwitchablePlayer(sources[current], () => {}), {
    initialProps: { uri },
  });
  const go = async (next: string, keepPlayer: boolean) => {
    hook.result.current.keepPlayerFor(keepPlayer ? next : null);
    await hook.rerender({ uri: next });
  };
  const current = () => hook.result.current.player as unknown as FakePlayer;
  return { hook, go, current };
}

beforeEach(() => mockCreated.splice(0));

describe('useSwitchablePlayer', () => {
  it('makes a new player for a new video, as expo-video does', async () => {
    const { go, current } = await open('a');
    await go('b', false);
    expect(mockCreated.map((p) => p.createdFrom)).toEqual(['a', 'b']);
    expect(current().createdFrom).toBe('b');
    expect(mockCreated.flatMap((p) => p.replaced)).toEqual([]);
  });

  it('keeps one player through several videos when asked to', async () => {
    const { go, current } = await open('a');
    await go('b', true);
    await go('c', true);
    expect(mockCreated).toHaveLength(1);
    expect(current().replaced).toEqual(['b', 'c']);
  });

  it('loads the first video again when going back to it', async () => {
    const { go, current } = await open('a');
    await go('b', true);
    // expo-video sees the source this player was created from, and does nothing.
    await go('a', false);
    expect(mockCreated).toHaveLength(1);
    expect(current().replaced).toEqual(['b', 'a']);
  });

  it('gives a video its own player when it is opened normally later on', async () => {
    const { go, current } = await open('a');
    await go('b', true);
    await go('c', false);
    await go('b', false);
    expect(current().createdFrom).toBe('b');
    expect(current().replaced).toEqual([]);
  });

  it('is switching until the new file has loaded', async () => {
    const { hook, go, current } = await open('a');
    const switching = hook.result.current.switchingRef;
    expect(switching.current).toBe(false);
    await go('b', true);
    expect(switching.current).toBe(true);
    await act(async () => current().load());
    expect(switching.current).toBe(false);
  });

  it('stops switching when a new player takes over before the file loaded', async () => {
    const { hook, go } = await open('a');
    await go('b', true);
    await go('c', false);
    expect(hook.result.current.switchingRef.current).toBe(false);
  });
});
