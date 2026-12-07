import type { LibraryVideo } from './types';

export type FolderFilterMode = 'exclude' | 'include';

export interface LibraryFilter {
  /** Hide videos strictly shorter than this many ms. null = no minimum. */
  minDurationMs: number | null;
  /** Hide videos strictly longer than this many ms. null = no maximum. */
  maxDurationMs: number | null;
  /** Case-insensitive substring-or-glob patterns; a video matching ANY is hidden. */
  namePatterns: string[];
  /** Folder paths (LibraryVideo.folder) selected for the folder filter. */
  ignoredFolders: string[];
  folderMode?: FolderFilterMode;
}

export const EMPTY_FILTER: LibraryFilter = {
  minDurationMs: null,
  maxDurationMs: null,
  namePatterns: [],
  ignoredFolders: [],
  folderMode: 'exclude',
};

/**
 * Keep videos whose duration is within [min, max]. Videos with unknown
 * (null) duration are always kept — we don't hide what we can't measure.
 * Comparison is strict, so a video exactly at a threshold stays visible.
 * An empty filter is a pass-through (returns the same array reference).
 */
export function applyLengthFilter(videos: LibraryVideo[], filter: LibraryFilter): LibraryVideo[] {
  const { minDurationMs, maxDurationMs } = filter;
  if (minDurationMs == null && maxDurationMs == null) return videos;
  return videos.filter((video) => {
    const d = video.durationMs;
    if (d == null) return true;
    if (minDurationMs != null && d < minDurationMs) return false;
    if (maxDurationMs != null && d > maxDurationMs) return false;
    return true;
  });
}

export type LengthUnit = 'sec' | 'min' | 'hr';

const UNIT_MS: Record<LengthUnit, number> = { sec: 1_000, min: 60_000, hr: 3_600_000 };
const UNIT_SUFFIX: Record<LengthUnit, string> = { sec: 's', min: 'm', hr: 'h' };

export function partsToMs(value: number, unit: LengthUnit): number {
  return Math.round(value * UNIT_MS[unit]);
}

export function msToParts(ms: number): { value: number; unit: LengthUnit } {
  if (ms % UNIT_MS.hr === 0) return { value: ms / UNIT_MS.hr, unit: 'hr' };
  if (ms % UNIT_MS.min === 0) return { value: ms / UNIT_MS.min, unit: 'min' };
  return { value: Math.round(ms / UNIT_MS.sec), unit: 'sec' };
}

export function formatLengthShort(ms: number): string {
  const { value, unit } = msToParts(ms);
  return `${value}${UNIT_SUFFIX[unit]}`;
}

/** Translate a glob (with * and ?) into an anchored, case-insensitive RegExp. */
function globToRegExp(glob: string): RegExp {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&'); // escape regex metachars (not * or ?)
  const translated = escaped.replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${translated}$`, 'i');
}

function compileNameMatcher(pattern: string): ((filename: string) => boolean) | null {
  const p = pattern.trim();
  if (p === '') return null;
  if (p.includes('*') || p.includes('?')) {
    const re = globToRegExp(p);
    return (filename) => re.test(filename);
  }
  const needle = p.toLowerCase();
  return (filename) => filename.toLowerCase().includes(needle);
}

/**
 * Case-insensitive. If the (trimmed) pattern contains * or ?, it is a glob
 * matched against the whole filename; otherwise it is a substring "contains".
 * A blank/whitespace pattern never matches (no-op safety).
 */
export function matchesNamePattern(filename: string, pattern: string): boolean {
  const match = compileNameMatcher(pattern);
  return match ? match(filename) : false;
}

/** Hide a video if its filename matches ANY pattern. Empty list = pass-through. */
export function applyNameFilter(videos: LibraryVideo[], patterns: string[]): LibraryVideo[] {
  if (patterns.length === 0) return videos;
  const matchers = patterns
    .map(compileNameMatcher)
    .filter((m): m is (filename: string) => boolean => m !== null);
  if (matchers.length === 0) return videos;
  return videos.filter((video) => !matchers.some((match) => match(video.filename)));
}

/** Filter by exact folder path. An empty selection is a pass-through in either mode. */
export function applyFolderFilter(
  videos: LibraryVideo[],
  folders: string[],
  mode: FolderFilterMode = 'exclude',
): LibraryVideo[] {
  if (folders.length === 0) return videos;
  const selected = new Set(folders);
  return videos.filter((video) => selected.has(video.folder) === (mode === 'include'));
}

/** Compose length + name + folder. The single entry point used by the library hooks. */
export function applyFilters(videos: LibraryVideo[], filter: LibraryFilter): LibraryVideo[] {
  let result = applyLengthFilter(videos, filter);
  result = applyNameFilter(result, filter.namePatterns);
  result = applyFolderFilter(result, filter.ignoredFolders, filter.folderMode);
  return result;
}
