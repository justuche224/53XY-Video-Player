import { useEffect, useState } from 'react';
import type { VideoPlayer } from 'expo-video';

import type { SubtitleStyle } from '@/subtitles/subtitle-style';
import { SubtitleOverlay } from './subtitle-overlay';

/**
 * The selected built-in subtitle track, drawn like a loaded file.
 *
 * The VideoView's own text is turned off with `hidesTextSubtitles`, because it
 * ignores the app's subtitle settings, sits under the controls and is cut off
 * when the video is zoomed. Image subtitles have no text, so they never get here
 * and the VideoView still draws them.
 *
 * The line is kept here rather than on the player screen, which would otherwise
 * re-render with every line. Keep this mounted in picture-in-picture, `hidden`:
 * it then still knows the current line when the app comes back.
 */
export function EmbeddedSubtitleOverlay({
  player,
  hidden,
  styleConfig,
  lifted,
}: {
  player: VideoPlayer;
  hidden: boolean;
  styleConfig: SubtitleStyle;
  lifted: boolean;
}) {
  // Kept with its player, so a line from the last video can't show on the next.
  const [line, setLine] = useState<{ player: VideoPlayer; text: string } | null>(null);

  useEffect(() => {
    const sub = player.addListener('subtitleCueChange', ({ text }) => {
      setLine({ player, text: text.trim() });
    });
    return () => sub.remove();
  }, [player]);

  if (hidden || line?.player !== player) return null;
  return <SubtitleOverlay text={line.text} styleConfig={styleConfig} lifted={lifted} />;
}
