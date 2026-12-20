import { Dimensions, type View } from 'react-native';

import type { LibraryVideo } from '@/library/types';
import { getExistingThumbnailUri } from '@/media/thumb-cache';
import { THUMB_WIDTH_CARD, THUMB_WIDTH_HERO } from '@/media/thumb-policy';
import {
  clearPlayerTransition,
  resolveVideoAspectRatio,
  stashPlayerTransition,
  type ScreenRect,
} from './player-transition';

const MEASURE_TIMEOUT_MS = 150;

/**
 * Resolves the freshest available thumbnail URI for `video`, checking the
 * synchronous in-memory/on-disk thumbnail store when `video.thumbUri` on the
 * `LibraryProvider` snapshot is still `null` (e.g. episodes lazily extracted
 * during this session).
 */
function resolveTransitionThumbUri(video: LibraryVideo, preferHero = false): string | null {
  if (preferHero) {
    const heroUri = getExistingThumbnailUri(video.id, THUMB_WIDTH_HERO);
    if (heroUri) return heroUri;
  }
  return video.thumbUri ?? getExistingThumbnailUri(video.id, THUMB_WIDTH_CARD);
}

/**
 * Measures a thumbnail container's root-relative on-screen coordinates and
 * stashes them for the incoming `/player` screen before firing `navigate()`.
 *
 * Uses `View.measure` (`pageX, pageY`) rather than `measureInWindow`: on
 * Android edge-to-edge (RN Fabric), `measureInWindow` adds `viewportOffset`
 * (`-statusBarHeight`), shifting the starting rect upward by the status-bar
 * height relative to `/player`'s full-screen `StyleSheet.absoluteFill` stage,
 * whereas `measure` returns exact root coordinates while still accounting for
 * `ScrollView` / `FlashList` scroll offsets and transforms.
 */
export function measureAndLaunchPlayer(
  node: View | null | undefined,
  {
    video,
    sourceRadius,
    preferHero = false,
    navigate,
  }: {
    video: LibraryVideo;
    sourceRadius: number;
    preferHero?: boolean;
    navigate: () => void;
  },
): void {
  const canMeasure = Boolean(
    node && (typeof node.measure === 'function' || typeof node.measureInWindow === 'function'),
  );
  if (typeof jest !== 'undefined' || !canMeasure || !node) {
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
    const thumbUri = resolveTransitionThumbUri(video, preferHero);
    if (rect && rect.width > 0 && rect.height > 0 && thumbUri) {
      const win = Dimensions.get('window');
      stashPlayerTransition({
        videoId: video.id,
        thumbUri,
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
    if (typeof node.measure === 'function') {
      node.measure((_x, _y, width, height, pageX, pageY) => {
        finish({ x: pageX, y: pageY, width, height });
      });
    } else {
      node.measureInWindow((x, y, width, height) => {
        finish({ x, y, width, height });
      });
    }
  } catch {
    finish(null);
  }
}

/**
 * Convenience helper for components that pass an already-measured rect straight
 * to a parent navigation callback.
 */
export function stashMeasuredVideoTransition(
  video: LibraryVideo,
  rect: ScreenRect | null | undefined,
  sourceRadius: number,
  preferHero = false,
): void {
  const thumbUri = resolveTransitionThumbUri(video, preferHero);
  if (!rect || rect.width <= 0 || rect.height <= 0 || !thumbUri) {
    clearPlayerTransition();
    return;
  }
  const win = Dimensions.get('window');
  stashPlayerTransition({
    videoId: video.id,
    thumbUri,
    sourceRect: rect,
    sourceRadius,
    aspectRatio: resolveVideoAspectRatio(video, rect),
    originWindow: { width: win.width, height: win.height },
  });
}
