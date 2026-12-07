import type { ProgressEntry } from '@/db/progress-repo';
import { parseEpisode } from './parse-episode';
import type { LibraryVideo } from './types';

export type Season = number | null;

export interface SeasonHeaderRow {
  kind: 'header';
  key: string;
  season: Season;
  label: string;
  items: readonly LibraryVideo[];
  watchedCount: number;
  totalCount: number;
  allWatched: boolean;
  collapsed: boolean;
}

export interface SeasonEpisodeRow {
  kind: 'episode';
  key: string;
  video: LibraryVideo;
}

export type SeasonRow = SeasonHeaderRow | SeasonEpisodeRow;

function episodeRow(video: LibraryVideo): SeasonEpisodeRow {
  return { kind: 'episode', key: video.id, video };
}

export function buildSeasonRows(
  items: readonly LibraryVideo[],
  progress: ReadonlyMap<string, ProgressEntry>,
  collapsedSeasons: ReadonlySet<Season>,
): SeasonRow[] {
  const buckets = new Map<number, LibraryVideo[]>();
  const extras: LibraryVideo[] = [];
  for (const video of items) {
    const { season } = parseEpisode(video.filename);
    if (season === null) {
      extras.push(video);
    } else {
      const bucket = buckets.get(season);
      if (bucket) bucket.push(video);
      else buckets.set(season, [video]);
    }
  }

  if (buckets.size < 2) return items.map(episodeRow);

  const sections: [Season, LibraryVideo[]][] = [...buckets].sort(([a], [b]) => a - b);
  if (extras.length > 0) sections.push([null, extras]);

  return sections.flatMap(([season, videos]): SeasonRow[] => {
    const watchedCount = videos.filter((video) => progress.get(video.id)?.completed).length;
    const collapsed = collapsedSeasons.has(season);
    const header: SeasonHeaderRow = {
      kind: 'header',
      key: season === null ? 'season:extras' : `season:${season}`,
      season,
      label: season === null ? 'Extras' : `Season ${season}`,
      items: videos,
      watchedCount,
      totalCount: videos.length,
      allWatched: watchedCount === videos.length,
      collapsed,
    };
    return collapsed ? [header] : [header, ...videos.map(episodeRow)];
  });
}
