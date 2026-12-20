import { Dimensions, type View } from 'react-native';

import type { LibraryVideo } from '@/library/types';
import {
  clearPlayerTransition,
  resolveVideoAspectRatio,
  stashPlayerTransition,
  type ScreenRect,
} from './player-transition';

const MEASURE_TIMEOUT_MS = 60;

/**
 * Measures a thumbnail container's on-screen coordinates and stashes them for
 * the incoming `/player` screen before firing `navigate()`. Falls back
 * immediately without blocking navigation in Jest or when measurement is
 * unavailable, and guards with a short timeout so a detached recycled cell can
 * never swallow a tap.
 */
export function measureAndLaunchPlayer(
  node: View | null | undefined,
  {
    video,
    sourceRadius,
    navigate,
  }: {
    video: LibraryVideo;
    sourceRadius: number;
    navigate: () => void;
  },
): void {
  if (typeof jest !== 'undefined' || !node || typeof node.measureInWindow !== 'function') {
    clearPlayerTransition();
    navigate();
    return;
  }

  let finished = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const finish = (rect: ScreenRect | null) => {
    if (finished) return;
    finished = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (rect && rect.width > 0 && rect.height > 0) {
      const win = Dimensions.get('window');
      stashPlayerTransition({
        videoId: video.id,
        thumbUri: video.thumbUri,
        sourceRect: rect,
        sourceRadius,
        aspectRatio: resolveVideoAspectRatio(video, rect),
        originWindow: { width: win.width, height: win.height },
      });
    } else {
      clearPlayerTransition();
    }
    navigate();
  };

  timer = setTimeout(() => finish(null), MEASURE_TIMEOUT_MS);

  try {
    node.measureInWindow((x, y, width, height) => {
      finish({ x, y, width, height });
    });
  } catch {
    finish(null);
  }
}

/**
 * Convenience helper for components that pass an already-measured rect (e.g.
 * `MediaCard`, `MediaRow`, `HomeHero`, `UpNextShelf`) straight to a parent
 * navigation callback.
 */
export function stashMeasuredVideoTransition(
  video: LibraryVideo,
  rect: ScreenRect | null | undefined,
  sourceRadius: number,
): void {
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    clearPlayerTransition();
    return;
  }
  const win = Dimensions.get('window');
  stashPlayerTransition({
    videoId: video.id,
    thumbUri: video.thumbUri,
    sourceRect: rect,
    sourceRadius,
    aspectRatio: resolveVideoAspectRatio(video, rect),
    originWindow: { width: win.width, height: win.height },
  });
}
