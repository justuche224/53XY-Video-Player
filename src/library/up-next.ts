import type { ProgressEntry, ProgressMap } from '@/db/progress-repo';
import { shouldResume } from '@/player/resume';
import type { Group, LibraryVideo } from './types';

export const UP_NEXT_STALE_MS = 60 * 24 * 60 * 60 * 1000;
export const UP_NEXT_LIMIT = 12;
export const NEW_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

export interface UpNextItem {
  group: Group;
  video: LibraryVideo;
  kind: 'continue' | 'next';
  percent: number;
  isNew: boolean;
  lastPlayedAt: number;
}

function isShow(group: Group): boolean {
  return group.kind === 'name' && group.items.length >= 2;
}

export function newEpisodeIds(nameGroups: Group[], progress: ProgressMap, nowMs: number): Set<string> {
  const ids = new Set<string>();

  for (const group of nameGroups) {
    if (!isShow(group) || !group.items.some(({ id }) => progress.has(id))) continue;

    const earliestFirstSeenAt = group.items.reduce(
      (earliest, { firstSeenAt }) => Math.min(earliest, firstSeenAt ?? 0),
      Infinity,
    );

    for (const { id, firstSeenAt } of group.items) {
      if (
        typeof firstSeenAt === 'number' &&
        firstSeenAt > 0 &&
        firstSeenAt > earliestFirstSeenAt &&
        nowMs - firstSeenAt <= NEW_WINDOW_MS &&
        !progress.has(id)
      ) {
        ids.add(id);
      }
    }
  }

  return ids;
}

export function buildUpNext(
  nameGroups: Group[],
  progress: ProgressMap,
  nowMs: number,
  opts?: { excludeVideoId?: string | null },
): UpNextItem[] {
  const newIds = newEpisodeIds(nameGroups, progress, nowMs);
  const items: UpNextItem[] = [];

  for (const group of nameGroups) {
    if (!isShow(group)) continue;

    let latest: { index: number; entry: ProgressEntry } | undefined;
    for (const [index, video] of group.items.entries()) {
      const entry = progress.get(video.id);
      // Replace ties so the later episode in group order wins.
      if (entry && (!latest || entry.lastPlayedAt >= latest.entry.lastPlayedAt)) {
        latest = { index, entry };
      }
    }
    if (!latest || nowMs - latest.entry.lastPlayedAt > UP_NEXT_STALE_MS) continue;

    const { lastPlayedAt, positionMs, percent } = latest.entry;
    const resume = shouldResume(positionMs, percent);
    const video = resume
      ? group.items[latest.index]
      : group.items.find((item, index) => index >= latest.index && !progress.get(item.id)?.completed);

    if (video && video.id !== opts?.excludeVideoId) {
      items.push({
        group,
        video,
        kind: resume ? 'continue' : 'next',
        percent: resume ? percent : 0,
        isNew: newIds.has(video.id),
        lastPlayedAt,
      });
    }
  }

  return items.sort((a, b) => b.lastPlayedAt - a.lastPlayedAt).slice(0, UP_NEXT_LIMIT);
}
