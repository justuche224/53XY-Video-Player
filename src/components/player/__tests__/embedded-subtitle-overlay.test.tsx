import { act, render, screen } from '@testing-library/react-native';
import type { VideoPlayer } from 'expo-video';

import { DEFAULT_SUBTITLE_STYLE, SUBTITLE_FONT_SIZES } from '@/subtitles/subtitle-style';
import { EmbeddedSubtitleOverlay } from '../embedded-subtitle-overlay';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

type CueListener = (payload: { text: string }) => void;

function fakePlayer() {
  const listeners = new Set<CueListener>();
  return {
    player: {
      addListener: (_event: string, listener: CueListener) => {
        listeners.add(listener);
        return { remove: () => listeners.delete(listener) };
      },
    } as unknown as VideoPlayer,
    cue: (text: string) => act(async () => listeners.forEach((l) => l({ text }))),
    listeners,
  };
}

const style = { ...DEFAULT_SUBTITLE_STYLE, size: 'xl' as const, bold: true };

describe('EmbeddedSubtitleOverlay', () => {
  it("draws the built-in line in the app's subtitle style, then clears it", async () => {
    const { player, cue } = fakePlayer();
    await render(<EmbeddedSubtitleOverlay player={player} hidden={false} styleConfig={style} lifted={false} />);
    await cue('Where were you?\n');
    expect(screen.getByText('Where were you?')).toHaveStyle({
      fontSize: SUBTITLE_FONT_SIZES.xl,
      fontWeight: '700',
    });
    await cue('');
    expect(screen.queryByText('Where were you?')).toBeNull();
  });

  it('draws nothing while hidden but shows the current line afterwards', async () => {
    const { player, cue } = fakePlayer();
    const { rerender } = await render(
      <EmbeddedSubtitleOverlay player={player} hidden styleConfig={style} lifted={false} />,
    );
    await cue('Still talking');
    expect(screen.queryByText('Still talking')).toBeNull();
    await rerender(<EmbeddedSubtitleOverlay player={player} hidden={false} styleConfig={style} lifted={false} />);
    expect(screen.getByText('Still talking')).toBeOnTheScreen();
  });

  it("drops the last file's line when the player changes", async () => {
    const first = fakePlayer();
    const second = fakePlayer();
    const { rerender } = await render(
      <EmbeddedSubtitleOverlay player={first.player} hidden={false} styleConfig={style} lifted={false} />,
    );
    await first.cue('Old line');
    await rerender(
      <EmbeddedSubtitleOverlay player={second.player} hidden={false} styleConfig={style} lifted={false} />,
    );
    expect(screen.queryByText('Old line')).toBeNull();
    expect(first.listeners.size).toBe(0);
    await second.cue('New line');
    expect(screen.getByText('New line')).toBeOnTheScreen();
  });
});
