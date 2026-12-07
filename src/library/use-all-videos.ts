import { useLibraryData } from './library-provider';
import type { LibraryVideo } from './types';

/** Returns the full, unfiltered library from the shared LibraryProvider cache. */
export function useAllVideos(): LibraryVideo[] {
  return useLibraryData().videos;
}
