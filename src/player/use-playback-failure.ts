import { File } from 'expo-file-system';
import type { VideoPlayer } from 'expo-video';
import { useEffect, useMemo, useState } from 'react';

import { playbackErrorReason } from './playback-error';

function fileExists(uri: string): boolean {
  // Only a path on the phone can be checked. Anything else is assumed present.
  if (!uri.startsWith('file:')) return true;
  try {
    return new File(uri).exists;
  } catch {
    return true;
  }
}

/** Why the current video can't play, or null while it can. */
export function usePlaybackFailure(player: VideoPlayer, uri: string): string | null {
  // Kept with its player, so one video's failure can't show on the next.
  const [failure, setFailure] = useState<{ player: VideoPlayer; code: string | null } | null>(null);

  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status, error }) => {
      setFailure(status === 'error' ? { player, code: error?.code ?? null } : null);
    });
    if (player.status === 'error') setFailure({ player, code: null });
    return () => sub.remove();
  }, [player]);

  return useMemo(
    () => (failure?.player === player ? playbackErrorReason(failure.code, () => fileExists(uri)) : null),
    [failure, player, uri],
  );
}
