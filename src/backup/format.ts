import { EMPTY_SHOW_PREFS, type ShowPrefs, type TrackMemory } from '@/db/show-prefs-repo';

/**
 * What the library knows that a scan cannot find out again. Videos are named
 * by file name, length and folder — ids mean nothing on another phone.
 */
export interface Backup {
  /** Which installation wrote it. Automatic backups only replace their own. */
  installId: string;
  createdAt: number;
  videos: BackupVideo[];
  playlists: BackupPlaylist[];
  shows: BackupShow[];
}

export interface BackupVideo {
  filename: string;
  durationMs: number | null;
  folder: string;
  /** The group it was put in by hand. */
  group: string | null;
  progress: BackupProgress | null;
}

export interface BackupProgress {
  positionMs: number;
  percent: number;
  completed: boolean;
  lastPlayedAt: number;
  displayMode: string | null;
  subtitleUri: string | null;
  subtitleDelayMs: number;
  embeddedSubtitleId: string | null;
  subtitleUserSet: boolean;
}

export interface BackupPlaylist {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** Positions in `videos`, in playlist order. */
  items: number[];
}

export interface BackupShow {
  key: string;
  prefs: ShowPrefs;
}

const APP = '53XY';
const VERSION = 1;

export function toBackupJson(backup: Backup): string {
  return JSON.stringify({ app: APP, version: VERSION, ...backup });
}

/**
 * Null when the text is not a backup at all. Otherwise tolerant, like the
 * moments manifest: one damaged entry, or a file from a newer version, must
 * not cost the user the rest.
 */
export function parseBackup(text: string): Backup | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const root = record(parsed);
  if (root.app !== APP || !Array.isArray(root.videos)) return null;

  const videos: BackupVideo[] = [];
  // Playlists point at positions, so remember where each kept entry went.
  const positions = new Map<number, number>();
  root.videos.forEach((raw: unknown, index) => {
    const video = parseVideo(record(raw));
    if (video) positions.set(index, videos.push(video) - 1);
  });

  return {
    installId: str(root.installId) ?? '',
    createdAt: num(root.createdAt) ?? 0,
    videos,
    playlists: list(root.playlists).flatMap((raw) => {
      const r = record(raw);
      const id = str(r.id);
      const name = str(r.name);
      if (id === null || name === null) return [];
      const createdAt = num(r.createdAt) ?? 0;
      return [{
        id,
        name,
        createdAt,
        updatedAt: num(r.updatedAt) ?? createdAt,
        items: list(r.items).flatMap((item) => {
          const position = typeof item === 'number' ? positions.get(item) : undefined;
          return position === undefined ? [] : [position];
        }),
      }];
    }),
    shows: list(root.shows).flatMap((raw) => {
      const r = record(raw);
      const key = str(r.key);
      return key === null ? [] : [{ key, prefs: parsePrefs(record(r.prefs)) }];
    }),
  };
}

function parseVideo(r: Record<string, unknown>): BackupVideo | null {
  const filename = str(r.filename);
  if (filename === null) return null;
  return {
    filename,
    durationMs: num(r.durationMs),
    folder: str(r.folder) ?? '',
    group: str(r.group),
    progress: parseProgress(record(r.progress)),
  };
}

function parseProgress(r: Record<string, unknown>): BackupProgress | null {
  const lastPlayedAt = num(r.lastPlayedAt);
  if (lastPlayedAt === null) return null;
  return {
    positionMs: num(r.positionMs) ?? 0,
    percent: num(r.percent) ?? 0,
    completed: r.completed === true,
    lastPlayedAt,
    displayMode: str(r.displayMode),
    subtitleUri: str(r.subtitleUri),
    subtitleDelayMs: num(r.subtitleDelayMs) ?? 0,
    embeddedSubtitleId: str(r.embeddedSubtitleId),
    subtitleUserSet: r.subtitleUserSet === true,
  };
}

function parsePrefs(r: Record<string, unknown>): ShowPrefs {
  return {
    ...EMPTY_SHOW_PREFS,
    introSec: num(r.introSec),
    introStartSec: num(r.introStartSec),
    creditsSec: num(r.creditsSec),
    rate: num(r.rate),
    audio: parseTrack(r.audio),
    subtitle: r.subtitle === 'off' ? 'off' : parseTrack(r.subtitle),
    displayMode: str(r.displayMode),
    creditsNudges: num(r.creditsNudges) ?? 0,
  };
}

function parseTrack(raw: unknown): TrackMemory | null {
  const r = record(raw);
  const track = { language: str(r.language), name: str(r.name), index: num(r.index) };
  return track.language === null && track.name === null && track.index === null ? null : track;
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
