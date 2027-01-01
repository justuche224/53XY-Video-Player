import { normalizeTitle } from './normalize-title';
import type { LibraryVideo } from './types';

/** How long a missing file with nothing saved about it is remembered. */
export const MISSING_KEEP_MS = 30 * 24 * 60 * 60 * 1000;

/** Same name and folder: another download of an episode may drift a little. */
const SAME_FOLDER_TOLERANCE_MS = 1_000;
/**
 * The very same file measures the same whatever it is called and wherever it
 * lives, so this stays tight: episodes are often within a second of each other.
 */
const SAME_FILE_TOLERANCE_MS = 100;

/** A video the library knows about. `missingSince` is null while it is on the phone. */
export interface KnownVideo extends LibraryVideo {
  missingSince: number | null;
}

export interface ReconcilePlan {
  /** Known videos whose id now belongs to a different file, and the id they move to. */
  park: { id: string; parkedId: string }[];
  /** Scanned files that are new, changed, or back again. */
  save: LibraryVideo[];
  /** On the phone last time, not there now. */
  missing: string[];
  /** Files that came back under another id: everything saved moves `from` → `to`. */
  relink: { from: string; to: LibraryVideo }[];
}

/**
 * Compares what the library knows with what is on the phone.
 *
 * Saved history belongs to a file, and Android's ids are only a hint about
 * which file that is: a download deleted and fetched again gets a new id, and a
 * rebuilt media index, or this database restored onto another phone, puts old
 * ids on other videos. So a file that is gone is remembered rather than
 * deleted, and matched by name and length when it turns up again.
 */
export function planReconcile(
  known: KnownVideo[],
  scanned: LibraryVideo[],
  nowMs: number,
): ReconcilePlan {
  const knownById = new Map(known.map((v) => [v.id, v]));
  const scannedIds = new Set(scanned.map((v) => v.id));
  const isSameFile = sameFileCheck(known, scanned);

  const park: ReconcilePlan['park'] = [];
  const save: LibraryVideo[] = [];
  const newcomers = new Map<string, LibraryVideo[]>();

  for (const video of scanned) {
    const before = knownById.get(video.id);
    const sameFile = before !== undefined && isSameFile(before, video);
    if (sameFile && before.missingSince === null && !changed(before, video)) continue;
    save.push(video);
    if (sameFile) continue;
    if (before) park.push({ id: video.id, parkedId: `gone:${video.id}:${nowMs}` });
    const key = nameKey(video);
    newcomers.set(key, [...(newcomers.get(key) ?? []), video]);
  }

  const parkedIds = new Map(park.map((p) => [p.id, p.parkedId]));
  const missing: string[] = [];
  const relink: ReconcilePlan['relink'] = [];

  for (const video of known) {
    const parkedId = parkedIds.get(video.id);
    if (scannedIds.has(video.id) && parkedId === undefined) continue;
    if (parkedId === undefined && video.missingSince === null) missing.push(video.id);
    const to = findSameFile(video, newcomers.get(nameKey(video)) ?? []);
    if (to) relink.push({ from: parkedId ?? video.id, to });
  }

  return { park, save, missing, relink };
}

const nameKey = (v: { filename: string }) => v.filename.toLowerCase();

/**
 * Whether the file listed under an id now is the one that was listed under it
 * before, when both may have been renamed, moved or replaced since.
 */
function sameFileCheck(known: KnownVideo[], scanned: LibraryVideo[]) {
  const asItWas = (v: LibraryVideo) => `${v.durationMs}|${v.modifiedAt}|${v.uri}`;
  const knownFiles = new Set(known.map(asItWas));
  const knownPaths = new Set(known.filter((v) => v.missingSince === null).map((v) => v.uri));
  const scannedPaths = new Set(scanned.map((v) => v.uri));

  return (before: KnownVideo, video: LibraryVideo): boolean => {
    if (before.uri === video.uri) return true;
    // A file that is exactly where and as it was has not come from another path.
    if (knownFiles.has(asItWas(video))) return false;
    if (before.durationMs !== null && video.durationMs !== null &&
      Math.abs(before.durationMs - video.durationMs) > SAME_FILE_TOLERANCE_MS) return false;
    // Renaming or moving a file leaves the time it was last written alone.
    if (before.modifiedAt !== null && before.modifiedAt === video.modifiedAt) return true;
    // Some apps set that time too. Then the old path has to be empty now, and
    // the new one cannot be where another video already was.
    return !scannedPaths.has(before.uri) && !knownPaths.has(video.uri);
  };
}

function changed(a: LibraryVideo, b: LibraryVideo): boolean {
  return (
    a.uri !== b.uri ||
    a.filename !== b.filename ||
    a.durationMs !== b.durationMs ||
    a.width !== b.width ||
    a.height !== b.height ||
    a.folder !== b.folder ||
    a.modifiedAt !== b.modifiedAt ||
    a.createdAt !== b.createdAt
  );
}

/**
 * Where a video's title comes from: its own name, or for one like "S01E01.mkv",
 * which every show has, the nearest folder that is more than a number.
 */
function titleSource({ filename, folder }: Pick<LibraryVideo, 'filename' | 'folder'>): string {
  const names = [filename, ...folder.split('/').reverse()];
  return names.find((name) => !/^\d*$/.test(normalizeTitle(name)))?.toLowerCase() ?? '';
}

/**
 * The candidate that is the same video file as `file`, by name and length.
 * Prefers the same folder, then the closest length, then the earlier candidate.
 */
export function findSameFile<T extends LibraryVideo>(
  file: Pick<LibraryVideo, 'filename' | 'folder' | 'durationMs'>,
  candidates: T[],
): T | null {
  const key = nameKey(file);
  let best: { video: T; sameFolder: boolean; drift: number } | null = null;
  for (const video of candidates) {
    if (nameKey(video) !== key) continue;
    const sameFolder = video.folder === file.folder;
    const measured = file.durationMs !== null && video.durationMs !== null;
    // Without both lengths only an identical path is convincing.
    if (!measured && !sameFolder) continue;
    const drift = measured ? Math.abs(file.durationMs! - video.durationMs!) : 0;
    if (drift > (sameFolder ? SAME_FOLDER_TOLERANCE_MS : SAME_FILE_TOLERANCE_MS)) continue;
    if (!sameFolder && titleSource(video) !== titleSource(file)) continue;
    const better =
      best === null ||
      (sameFolder && !best.sameFolder) ||
      (sameFolder === best.sameFolder && drift < best.drift);
    if (better) best = { video, sameFolder, drift };
  }
  return best?.video ?? null;
}
