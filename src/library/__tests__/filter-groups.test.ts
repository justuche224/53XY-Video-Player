import type { ProgressMap } from '@/db/progress-repo';
import { filterGroups, filterGroupsByWatchState, filterVideosByWatchState } from '../filter-groups';
import type { Group } from '../types';

const g = (title: string): Group => ({ key: title.toLowerCase(), title, kind: 'name', items: [], count: 0 });

describe('filterGroups', () => {
  const groups = [g('Banshee'), g('Boston Legal'), g('Citadel')];
  it('returns all groups for an empty/whitespace query', () => {
    expect(filterGroups(groups, '')).toBe(groups);
    expect(filterGroups(groups, '   ')).toBe(groups);
  });
  it('matches case-insensitive substrings of the title', () => {
    expect(filterGroups(groups, 'bo').map((x) => x.title)).toEqual(['Boston Legal']);
    expect(filterGroups(groups, 'e').map((x) => x.title)).toEqual(['Banshee', 'Boston Legal', 'Citadel']);
  });
  it('returns empty when nothing matches', () => {
    expect(filterGroups(groups, 'zzz')).toEqual([]);
  });
});

function watchGroup(title: string, ...ids: string[]): Group {
  return {
    ...g(title),
    count: ids.length,
    items: ids.map((id) => ({
      id,
      uri: `file:///${id}.mp4`,
      filename: `${id}.mp4`,
      durationMs: null,
      width: null,
      height: null,
      folder: '/Videos',
      thumbUri: null,
      createdAt: null,
      modifiedAt: null,
    })),
  };
}

describe('filterGroupsByWatchState', () => {
  const started = watchGroup('Started', 'a');
  const partial = watchGroup('Partial', 'b', 'c');
  const completed = watchGroup('Completed', 'd');
  const fresh = watchGroup('Fresh', 'e', 'f');
  const groups = [started, partial, completed, fresh];
  const progress: ProgressMap = new Map([
    ['a', { percent: 0.4, positionMs: 400, completed: false, lastPlayedAt: 123 }],
    ['b', { percent: 1, positionMs: 0, completed: true, lastPlayedAt: 123 }],
    ['d', { percent: 0.2, positionMs: 200, completed: true, lastPlayedAt: 123 }],
    ['e', { percent: 0, positionMs: 0, completed: false, lastPlayedAt: 123 }],
  ]);

  it('returns the original array for all', () => {
    expect(filterGroupsByWatchState(groups, progress, 'all')).toBe(groups);
  });

  it('keeps unfinished playback and groups with some completed episodes', () => {
    expect(filterGroupsByWatchState(groups, progress, 'in-progress')).toEqual([started, partial]);
  });

  it('keeps every group that has an incomplete item', () => {
    expect(filterGroupsByWatchState(groups, progress, 'unwatched')).toEqual([started, partial, fresh]);
  });
});

describe('filterVideosByWatchState', () => {
  const videos = watchGroup('Any', 'new', 'half', 'done', 'again').items;
  const progress: ProgressMap = new Map([
    ['half', { percent: 0.4, positionMs: 400, completed: false, lastPlayedAt: 1 }],
    ['done', { percent: 1, positionMs: 0, completed: true, lastPlayedAt: 1 }],
    ['again', { percent: 0.3, positionMs: 300, completed: true, lastPlayedAt: 1 }],
  ]);
  const ids = (filter: 'all' | 'in-progress' | 'unwatched') =>
    filterVideosByWatchState(videos, progress, filter).map((v) => v.id);

  it('agrees with what the same filter does to a single video', () => {
    expect(ids('all')).toEqual(['new', 'half', 'done', 'again']);
    expect(ids('in-progress')).toEqual(['half']);
    expect(ids('unwatched')).toEqual(['new', 'half']);
  });
});
