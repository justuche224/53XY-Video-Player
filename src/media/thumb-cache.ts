import { Directory, File, Paths } from 'expo-file-system';

import { thumbFileName, THUMB_WIDTH_CARD } from './thumb-policy';

export const THUMB_DIR = 'thumbnails';

/**
 * Synchronous in-memory URI cache populated as thumbnails are served or
 * extracted, so tap-to-play transitions and MediaSession artwork never see a
 * stale `null` `video.thumbUri` from `LibraryProvider`'s startup snapshot.
 *
 * Kept separate from `thumbnails.ts` so UI components and tests that import
 * transition helpers never pull in the native `FrameGrabber` module.
 */
const resolvedUris = new Map<string, string>();

export function thumbFile(videoId: string, width: number): File {
  return new File(new Directory(Paths.document, THUMB_DIR), thumbFileName(videoId, width));
}

export function recordThumbnailUri(videoId: string, width: number, uri: string): void {
  resolvedUris.set(`${videoId}@${width}`, uri);
}

export function evictThumbnailUri(videoId: string, width: number): void {
  resolvedUris.delete(`${videoId}@${width}`);
}

/**
 * Synchronously returns an existing thumbnail URI (in-memory cache or on-disk
 * file) for `videoId`, or `null` when no file is present yet.
 */
export function getExistingThumbnailUri(
  videoId: string,
  width: number = THUMB_WIDTH_CARD,
): string | null {
  const key = `${videoId}@${width}`;
  const cached = resolvedUris.get(key);
  if (cached) return cached;
  try {
    const file = thumbFile(videoId, width);
    if (file.exists) {
      resolvedUris.set(key, file.uri);
      return file.uri;
    }
  } catch {
    // Ignore filesystem errors in tests or restricted environments.
  }
  return null;
}
