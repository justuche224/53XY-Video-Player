import { useMemo } from 'react';

import { useLibraryData } from '@/library/library-provider';
import { resolveShowKey } from './show-prefs';

/**
 * The show a video belongs to; nulls for a film, or for a video that is not in
 * the library. Deleted episodes count: the last one left on the phone is still
 * part of its show, and keeps the show's settings.
 */
export function useShow(videoId: string | null): { showKey: string | null; showTitle: string | null } {
  const { groupsWithGone } = useLibraryData();
  return useMemo(() => {
    const showKey = videoId === null ? null : resolveShowKey(videoId, groupsWithGone);
    const show = groupsWithGone.find((g) => g.kind === 'name' && g.key === showKey);
    return { showKey, showTitle: show?.title ?? null };
  }, [videoId, groupsWithGone]);
}
