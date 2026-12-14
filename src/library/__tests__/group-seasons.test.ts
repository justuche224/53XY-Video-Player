import type { ProgressMap } from '@/db/progress-repo';
import { buildSeasonRows } from '../group-seasons';
import type { LibraryVideo } from '../types';

function video(id: string, filename: string): LibraryVideo {
  return {
    id,
    filename,
    uri: `file:///${filename}`,
    durationMs: null,
    width: null,
    height: null,
    folder: '/',
    thumbUri: null,
    createdAt: null,
    modifiedAt: null,
  };
}

const s1e1 = video('1', 'Show.S01E01.mp4');
const s1e2 = video('2', 'Show.S01E02.mp4');
const s2e1 = video('3', 'Show 2x01.mp4');
const extra = video('4', 'Behind the scenes.mp4');
const episode = (item: LibraryVideo) => ({ kind: 'episode', key: item.id, video: item });

describe('buildSeasonRows', () => {
  it.each([{ items: [] }, { items: [extra] }, { items: [s1e2, extra, s1e1] }])(
    'passes through a group with fewer than two seasons (%j)',
    ({ items }) => {
      expect(buildSeasonRows(items, new Map(), new Set([1, null]))).toEqual(items.map(episode));
    },
  );

  it('orders seasons numerically and preserves incoming episode order within each bucket', () => {
    const special = video('5', 'Show.S00E01.mp4');
    const later = video('6', 'Show Season 10 Episode 1.mp4');
    const rows = buildSeasonRows([later, s2e1, s1e2, special, s1e1], new Map(), new Set());
    expect(rows.map((row) => row.kind === 'header' ? row.label : row.key)).toEqual([
      'Season 0', '5', 'Season 1', '2', '1', 'Season 2', '3', 'Season 10', '6',
    ]);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
  });

  it('places items without a season in a trailing Extras section', () => {
    const unnumbered = video('7', 'Show E03.mp4');
    const rows = buildSeasonRows([extra, s1e1, unnumbered, s2e1], new Map(), new Set());
    expect(rows.slice(-3)).toEqual([
      expect.objectContaining({
        kind: 'header', season: null, label: 'Extras', items: [extra, unnumbered],
        watchedCount: 0, totalCount: 2, allWatched: false, collapsed: false,
      }),
      episode(extra),
      episode(unnumbered),
    ]);
  });

  it('keeps collapsed headers and their complete item arrays while hiding their episodes', () => {
    const items = [s1e1, s2e1, s1e2, extra];
    const rows = buildSeasonRows(items, new Map(), new Set([1, null]));
    expect(rows).toEqual([
      expect.objectContaining({ kind: 'header', season: 1, items: [s1e1, s1e2], collapsed: true }),
      expect.objectContaining({ kind: 'header', season: 2, collapsed: false }),
      episode(s2e1),
      expect.objectContaining({ kind: 'header', season: null, collapsed: true }),
    ]);
    const expandedRows = buildSeasonRows(items, new Map(), new Set());
    expect(expandedRows[0]).toMatchObject({ key: rows[0].key, collapsed: false });
    expect(expandedRows.slice(1, 3)).toEqual([episode(s1e1), episode(s1e2)]);
  });

  it('counts completed flags even when a season is collapsed or an episode is being rewatched', () => {
    const progress: ProgressMap = new Map([
      [s1e1.id, { completed: true, percent: 0.2, positionMs: 100, lastPlayedAt: 123 }],
      [s1e2.id, { completed: false, percent: 0.99, positionMs: 900, lastPlayedAt: 123 }],
      [s2e1.id, { completed: true, percent: 1, positionMs: 0, lastPlayedAt: 123 }],
    ]);
    const headers = buildSeasonRows([s1e1, s1e2, s2e1, extra], progress, new Set([1]))
      .filter((row) => row.kind === 'header');
    expect(headers).toEqual([
      expect.objectContaining({ season: 1, watchedCount: 1, totalCount: 2, allWatched: false }),
      expect.objectContaining({ season: 2, watchedCount: 1, totalCount: 1, allWatched: true }),
      expect.objectContaining({ season: null, watchedCount: 0, totalCount: 1, allWatched: false }),
    ]);
  });
});
