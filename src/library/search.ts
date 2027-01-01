import { splitEpisode } from './parse-episode';
import type { EpisodeInfo, Group, LibraryVideo } from './types';

export interface SearchResult {
  /** Groups to show as usual. */
  groups: Group[];
  /** Episodes that match inside groups whose own title does not. */
  episodes: LibraryVideo[];
}

/** One letter matches half the library. */
const MIN_EPISODE_QUERY = 2;

/**
 * Finds shows by title and episodes by anything in their file name, with the
 * episode number understood however it is written ("s1e2", "1x02", "episode 2").
 */
export function searchLibrary(groups: Group[], query: string): SearchResult {
  const text = query.trim().toLowerCase();
  if (!text) return { groups, episodes: [] };

  const titleWords = toWords(text);
  const { info, rest } = splitEpisode(text);
  const wanted: Wanted = { ...info, words: toWords(rest) };
  const searchEpisodes = text.length >= MIN_EPISODE_QUERY && !isEmpty(wanted);

  const result: SearchResult = { groups: [], episodes: [] };
  for (const group of groups) {
    const titleMatches =
      group.title.toLowerCase().includes(text) ||
      (titleWords.length > 0 && hasWords(group.title, titleWords));
    if (titleMatches) {
      result.groups.push(group);
      continue;
    }
    if (!searchEpisodes) continue;
    const matches = group.items.filter((video) => isWanted(video.filename, wanted));
    if (matches.length === 0) continue;
    // A single video is its own card; there is no show to look inside.
    if (group.items.length === 1) result.groups.push(group);
    else result.episodes.push(...matches);
  }
  return result;
}

interface Wanted extends EpisodeInfo {
  words: string[];
}

const isEmpty = (w: Wanted) => w.words.length === 0 && w.season === null && w.episode === null;

function isWanted(filename: string, wanted: Wanted): boolean {
  if (wanted.season !== null || wanted.episode !== null) {
    const { info } = splitEpisode(filename);
    if (wanted.season !== null && info.season !== wanted.season) return false;
    if (wanted.episode !== null && info.episode !== wanted.episode) return false;
  }
  return hasWords(filename.replace(/\.[a-z0-9]{2,4}$/i, ''), wanted.words);
}

/** Every word starts some word of `text`, so "65" does not find "x265". */
function hasWords(text: string, words: string[]): boolean {
  const spaced = ` ${toWords(text).join(' ')}`;
  return words.every((word) => spaced.includes(` ${word}`));
}

function toWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’`]/g, '')
    .split(/[\s._\-–—()[\]{},;:!?&+#@~"“”/\\]+/)
    .filter((word) => word.length > 0);
}
