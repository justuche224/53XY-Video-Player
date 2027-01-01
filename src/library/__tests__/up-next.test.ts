import type { ProgressEntry, ProgressMap } from '@/db/progress-repo';
import type { Group, LibraryVideo } from '@/library/types';
import { buildUpNext, newEpisodeIds, NEW_WINDOW_MS, UP_NEXT_STALE_MS } from '../up-next';

const NOW = 1_000_000_000_000;
const DAY_MS = 24 * 60 * 60 * 1000;

const video = (id: string, firstSeenAt?: number): LibraryVideo => ({
  id,
  uri: `file:///${id}.mp4`,
  filename: `${id}.mp4`,
  durationMs: 100_000,
  width: null,
  height: null,
  folder: '/Shows',
  thumbUri: null,
  createdAt: null,
  modifiedAt: null,
  firstSeenAt,
});

const entry = (
  lastPlayedAt: number,
  percent: number,
  completed: boolean,
  positionMs: number,
): ProgressEntry => ({ lastPlayedAt, percent, completed, positionMs });

const show = (key: string, items: LibraryVideo[]): Group => ({
  key,
  title: key,
  kind: 'name',
  items,
  count: items.length,
});

const ep1 = video('ep1');
const ep2 = video('ep2');
const ep3 = video('ep3');
const ep4 = video('ep4');
const series = show('show', [ep1, ep2, ep3]);
const finished = entry(NOW, 1, true, 100_000);
const finishedEarlier = entry(NOW - 1, 1, true, 100_000);

describe('buildUpNext', () => {
  it('continues the most recently played episode when it can resume', () => {
    const progress: ProgressMap = new Map([
      [ep1.id, finishedEarlier],
      [ep2.id, entry(NOW, 0.4, false, 40_000)],
    ]);

    expect(buildUpNext([series], progress, NOW)).toEqual([
      { group: series, video: ep2, kind: 'continue', percent: 0.4, isNew: false, lastPlayedAt: NOW },
    ]);
  });

  it('selects the following unplayed episode after the latest completed episode', () => {
    const progress: ProgressMap = new Map([[ep2.id, finished]]);

    expect(buildUpNext([series], progress, NOW)).toEqual([
      { group: series, video: ep3, kind: 'next', percent: 0, isNew: false, lastPlayedAt: NOW },
    ]);
  });

  it('offers the latest episode as next when it was opened too briefly to resume', () => {
    const progress: ProgressMap = new Map([
      [ep1.id, finishedEarlier],
      [ep2.id, entry(NOW, 0.03, false, 3000)],
    ]);

    expect(buildUpNext([series], progress, NOW)).toMatchObject([{ video: ep2, kind: 'next' }]);
  });

  it('skips completed episodes and accepts an incomplete episode with progress', () => {
    const longerSeries = show('show', [ep1, ep2, ep3, ep4]);
    const progress: ProgressMap = new Map([
      [ep2.id, finished],
      [ep3.id, finishedEarlier],
      [ep4.id, entry(NOW - 2, 0.4, false, 40_000)],
    ]);

    expect(buildUpNext([longerSeries], progress, NOW)).toMatchObject([
      { video: ep4, kind: 'next', percent: 0 },
    ]);
  });

  it('does not wrap to an earlier unplayed episode', () => {
    expect(buildUpNext([series], new Map([[ep3.id, finished]]), NOW)).toEqual([]);
  });

  it('skips the completed next episode and selects an unplayed episode after it', () => {
    const longerSeries = show('show', [ep1, ep2, ep3, ep4]);
    const progress: ProgressMap = new Map([
      [ep2.id, finished],
      [ep3.id, finishedEarlier],
    ]);

    expect(buildUpNext([longerSeries], progress, NOW)).toMatchObject([
      { video: ep4, kind: 'next', percent: 0 },
    ]);
  });

  it('breaks timestamp ties in favor of the later episode in group order', () => {
    const progress: ProgressMap = new Map([
      [ep2.id, finished],
      [ep1.id, finished],
    ]);

    expect(buildUpNext([series], progress, NOW)).toMatchObject([{ video: ep3 }]);
  });

  it('continues the later episode when it ties with a completed earlier episode', () => {
    const progress: ProgressMap = new Map([
      [ep1.id, finished],
      [ep2.id, entry(NOW, 0.4, false, 40_000)],
    ]);

    expect(buildUpNext([series], progress, NOW)).toMatchObject([
      { video: ep2, kind: 'continue', percent: 0.4 },
    ]);
  });

  it('skips one-item name groups and folder groups', () => {
    const groups: Group[] = [
      show('single', [ep1]),
      { ...series, kind: 'folder' },
    ];
    const progress: ProgressMap = new Map([[ep1.id, entry(NOW, 0.4, false, 40_000)]]);

    expect(buildUpNext(groups, progress, NOW)).toEqual([]);
  });

  it('keeps a show at the stale cutoff and skips it one millisecond later', () => {
    const progress: ProgressMap = new Map([
      [ep1.id, entry(NOW - UP_NEXT_STALE_MS, 1, true, 100_000)],
    ]);

    expect(buildUpNext([series], progress, NOW)).toMatchObject([{ video: ep2 }]);
    expect(buildUpNext([series], progress, NOW + 1)).toEqual([]);
  });

  it('excludes only the item with the specified video ID', () => {
    const other = show('other', [ep3, ep4]);
    const progress: ProgressMap = new Map([
      [ep1.id, finished],
      [ep3.id, finishedEarlier],
    ]);

    expect(buildUpNext([series, other], progress, NOW, { excludeVideoId: ep2.id }))
      .toMatchObject([{ group: other, video: ep4 }]);
  });

  it('offers the next episode when the hero episode is finished', () => {
    const progress: ProgressMap = new Map([[ep2.id, finished]]);

    expect(buildUpNext([series], progress, NOW, { excludeVideoId: ep2.id }))
      .toMatchObject([{ video: ep3, kind: 'next' }]);
  });

  it('omits the shelf item when the hero episode can resume', () => {
    const progress: ProgressMap = new Map([[ep2.id, entry(NOW, 0.4, false, 40_000)]]);

    expect(buildUpNext([series], progress, NOW, { excludeVideoId: ep2.id })).toEqual([]);
  });

  it('sorts shows by latest play, newest first', () => {
    const groups = ['oldest', 'newest', 'middle'].map((key) =>
      show(key, [video(`${key}-1`), video(`${key}-2`)]),
    );
    const progress: ProgressMap = new Map([
      ['oldest-1', entry(NOW - 2, 1, true, 100_000)],
      ['newest-1', finished],
      ['middle-1', finishedEarlier],
    ]);

    expect(buildUpNext(groups, progress, NOW).map(({ group }) => group.key))
      .toEqual(['newest', 'middle', 'oldest']);
  });

  it('keeps only the 12 most recently played shows', () => {
    const groups = Array.from({ length: 13 }, (_, index) =>
      show(`show-${index}`, [video(`played-${index}`), video(`unplayed-${index}`)]),
    );
    const progress: ProgressMap = new Map(groups.map((group, index) => [
      group.items[0].id,
      entry(NOW - index, 1, true, 100_000),
    ]));

    expect(buildUpNext([...groups].reverse(), progress, NOW).map(({ group }) => group))
      .toEqual(groups.slice(0, 12));
  });

  it('brings a finished show back with its newly arrived episode marked new', () => {
    const recent = video(ep3.id, NOW - DAY_MS);
    const updatedSeries = show(series.key, [ep1, ep2, recent]);
    const progress: ProgressMap = new Map([
      [ep1.id, finishedEarlier],
      [ep2.id, finished],
    ]);

    expect(buildUpNext([updatedSeries], progress, NOW)).toEqual([
      { group: updatedSeries, video: recent, kind: 'next', percent: 0, isNew: true, lastPlayedAt: NOW },
    ]);
  });
});

describe('newEpisodeIds', () => {
  it('leaves both markers and the shelf empty on a fresh install', () => {
    const groups = [show('show', [video(ep1.id, NOW), video(ep2.id, NOW)])];
    const progress: ProgressMap = new Map();

    expect(newEpisodeIds(groups, progress, NOW)).toEqual(new Set());
    expect(buildUpNext(groups, progress, NOW)).toEqual([]);
  });

  it('does not mark episodes from the first scan after one episode is played', () => {
    const groups = [show('show', series.items.map(({ id }) => video(id, NOW)))];
    const progress: ProgressMap = new Map([[ep1.id, finished]]);

    expect(newEpisodeIds(groups, progress, NOW)).toEqual(new Set());
  });

  it('does not mark episodes with zero or missing first-seen timestamps', () => {
    const groups = [show('show', [ep1, video(ep2.id, 0), ep3])];

    expect(newEpisodeIds(groups, new Map([[ep1.id, finished]]), NOW)).toEqual(new Set());
  });

  it('marks an episode first seen yesterday when another episode has progress', () => {
    const groups = [show('show', [ep1, ep2, video(ep3.id, NOW - DAY_MS)])];

    expect(newEpisodeIds(groups, new Map([[ep1.id, finished]]), NOW)).toEqual(new Set([ep3.id]));
  });

  it('includes the exact new-window cutoff and skips an episode one millisecond older', () => {
    const groups = [show('show', [
      ep1,
      video(ep2.id, NOW - NEW_WINDOW_MS),
      video(ep3.id, NOW - NEW_WINDOW_MS - 1),
    ])];

    expect(newEpisodeIds(groups, new Map([[ep1.id, finished]]), NOW)).toEqual(new Set([ep2.id]));
  });

  it('does not mark a recent episode that already has progress', () => {
    const groups = [show('show', [ep1, ep2, video(ep3.id, NOW - DAY_MS)])];
    const progress: ProgressMap = new Map([
      [ep1.id, finishedEarlier],
      [ep3.id, entry(NOW, 0.4, false, 40_000)],
    ]);

    expect(newEpisodeIds(groups, progress, NOW)).toEqual(new Set());
  });

  it('only marks episodes in name groups with at least two items', () => {
    const recent = video(ep2.id, NOW);
    const groups: Group[] = [
      show('single', [recent]),
      { ...show('folder', [ep1, recent]), kind: 'folder' },
    ];

    expect(newEpisodeIds(groups, new Map([[ep1.id, finished]]), NOW)).toEqual(new Set());
  });
});

describe('episodes that are no longer on the phone', () => {
  const onPhone = show('show', [ep4]);
  const withGone = show('show', [ep1, ep2, ep3, ep4]);

  it('keeps a show in Up Next after its watched episodes are deleted', () => {
    const progress: ProgressMap = new Map([[ep2.id, finishedEarlier], [ep3.id, finished]]);
    expect(buildUpNext([onPhone], progress, NOW, { withGone: [withGone] })).toEqual([
      { group: onPhone, video: ep4, kind: 'next', percent: 0, isNew: false, lastPlayedAt: NOW },
    ]);
  });

  it('never offers a deleted episode, even a half-watched one', () => {
    const progress: ProgressMap = new Map([[ep3.id, entry(NOW, 0.4, false, 40_000)]]);
    expect(buildUpNext([onPhone], progress, NOW, { withGone: [withGone] })).toMatchObject([
      { video: ep4, kind: 'next' },
    ]);
    const earlierOnPhone = show('show', [ep1]);
    expect(
      buildUpNext([earlierOnPhone], progress, NOW, { withGone: [show('show', [ep1, ep3])] }),
    ).toEqual([]);
  });

  it('marks a new episode of a show whose older episodes were deleted', () => {
    const old = video('old', NOW - 90 * DAY_MS);
    const fresh = video('fresh', NOW - DAY_MS);
    const progress: ProgressMap = new Map([[old.id, finished]]);
    expect(newEpisodeIds([show('show', [old, fresh])], progress, NOW)).toEqual(new Set(['fresh']));
    expect(
      buildUpNext([show('show', [fresh])], progress, NOW, { withGone: [show('show', [old, fresh])] }),
    ).toMatchObject([{ video: fresh, isNew: true }]);
  });
});
