import type { ProgressMap } from '@/db/progress-repo';
import { shouldResume } from '@/player/resume';
import type { LibraryVideo } from './types';

export interface WatchedFile {
  video: LibraryVideo;
  /** 0 when the size could not be read. */
  bytes: number;
}

/**
 * Videos that have been watched to the end, biggest first. One you are in the
 * middle of watching again keeps its watched mark but is not offered here:
 * deleting cannot be undone.
 */
export function watchedFiles(
  videos: LibraryVideo[],
  progress: ProgressMap,
  sizeOf: (uri: string) => number,
): WatchedFile[] {
  return videos
    .filter((video) => {
      const entry = progress.get(video.id);
      return entry?.completed === true && !shouldResume(entry.positionMs, entry.percent);
    })
    .map((video) => ({ video, bytes: sizeOf(video.uri) }))
    .sort((a, b) => b.bytes - a.bytes || a.video.filename.localeCompare(b.video.filename));
}
