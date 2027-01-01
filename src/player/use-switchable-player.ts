import { useVideoPlayer, type VideoMetadata, type VideoPlayer } from 'expo-video';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { ignoreIfReleased } from './released-object';

export interface PlayerSource {
  uri: string;
  metadata?: VideoMetadata;
}

/**
 * The player for the current video.
 *
 * expo-video makes a new player whenever the source changes, and the VideoView
 * picks it up. In picture-in-picture the second half never happens: React can't
 * update native views there, so the new player would play to no screen. Call
 * `keepPlayerFor(uri)` before switching to that video and the player on screen
 * loads it instead. Call it with null for an ordinary switch.
 *
 * `switchingRef` is true from such a switch until the new file has loaded. In
 * between, the player's clock can still read the end of the old one.
 */
export function useSwitchablePlayer(source: PlayerSource, setup: (player: VideoPlayer) => void) {
  const keptRef = useRef<{ uri: string; createdFrom: PlayerSource } | null>(null);
  // A kept player must go on being asked for with the source it was created
  // from, because that is what useVideoPlayer compares.
  const createdFrom = useMemo(
    () => (keptRef.current?.uri === source.uri ? keptRef.current.createdFrom : source),
    [source],
  );
  const player = useVideoPlayer(createdFrom, setup);

  // The file each player really holds. Besides a kept player, this catches going
  // back to the video a kept player was created from: useVideoPlayer sees its old
  // source again and leaves it alone, with the wrong file loaded.
  const holdsRef = useRef<{ player: VideoPlayer; uri: string } | null>(null);
  const switchingRef = useRef(false);
  useEffect(() => {
    const holds = holdsRef.current?.player === player ? holdsRef.current.uri : createdFrom.uri;
    holdsRef.current = { player, uri: source.uri };
    switchingRef.current = holds !== source.uri;
    if (!switchingRef.current) return;
    const sub = player.addListener('sourceLoad', () => {
      switchingRef.current = false;
    });
    // Not replaceAsync: it detours through another native queue, so a play() or
    // seek made right after it could run first and be lost.
    ignoreIfReleased(() => player.replace(source, true), 'switchVideo');
    return () => sub.remove();
  }, [player, source, createdFrom]);

  const keepPlayerFor = useCallback(
    (uri: string | null) => {
      keptRef.current = uri === null ? null : { uri, createdFrom };
    },
    [createdFrom],
  );

  return { player, keepPlayerFor, switchingRef };
}
