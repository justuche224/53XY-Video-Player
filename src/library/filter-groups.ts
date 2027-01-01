import type { ProgressMap } from '@/db/progress-repo';
import type { Group, LibraryVideo } from './types';
import { groupWatched } from './watch-state';

export function filterGroups(groups: Group[], query: string): Group[] {
  const q = query.trim().toLowerCase();
  if (!q) return groups;
  return groups.filter((g) => g.title.toLowerCase().includes(q));
}

export type WatchFilter = 'all' | 'in-progress' | 'unwatched';

export function filterGroupsByWatchState(
  groups: Group[],
  progress: ProgressMap,
  watchFilter: WatchFilter,
): Group[] {
  if (watchFilter === 'all') return groups;
  return groups.filter(({ items }) => matchesWatchFilter(items, progress, watchFilter));
}

export function filterVideosByWatchState(
  videos: LibraryVideo[],
  progress: ProgressMap,
  watchFilter: WatchFilter,
): LibraryVideo[] {
  if (watchFilter === 'all') return videos;
  return videos.filter((video) => matchesWatchFilter([video], progress, watchFilter));
}

function matchesWatchFilter(
  items: LibraryVideo[],
  progress: ProgressMap,
  watchFilter: 'in-progress' | 'unwatched',
): boolean {
  if (groupWatched(items, progress)) return false;
  if (watchFilter === 'unwatched') return true;
  return items.some(({ id }) => {
    const entry = progress.get(id);
    return entry != null && (entry.completed || entry.percent > 0);
  });
}
