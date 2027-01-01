import type { SQLiteDatabase } from 'expo-sqlite';
import { EMBEDDED_SUBTITLE_OFF } from './progress-repo';

export interface TrackMemory {
  language: string | null;
  name: string | null;
  index: number | null;
}

export interface ShowPrefs {
  introSec: number | null; // null = global, 0 = off
  introStartSec: number | null; // null = no intro mark
  creditsSec: number | null; // seconds before the end
  rate: number | null;
  audio: TrackMemory | null;
  subtitle: TrackMemory | 'off' | null;
  displayMode: string | null;
  creditsNudges: number;
}

export const EMPTY_SHOW_PREFS: Readonly<ShowPrefs> = Object.freeze({
  introSec: null,
  introStartSec: null,
  creditsSec: null,
  rate: null,
  audio: null,
  subtitle: null,
  displayMode: null,
  creditsNudges: 0,
});

export type ShowPrefsPatch = Partial<Omit<ShowPrefs, 'creditsNudges'>>;

interface ShowPrefsRow {
  intro_sec: number | null;
  intro_start_sec: number | null;
  credits_sec: number | null;
  rate: number | null;
  audio_language: string | null;
  audio_name: string | null;
  audio_index: number | null;
  subtitle_language: string | null;
  subtitle_name: string | null;
  subtitle_index: number | null;
  display_mode: string | null;
  credits_nudges: number;
}

function readTrack(
  language: string | null,
  name: string | null,
  index: number | null,
): TrackMemory | null {
  return language === null && name === null && index === null
    ? null
    : { language, name, index };
}

const COLUMNS = `intro_sec, intro_start_sec, credits_sec, rate, audio_language, audio_name, audio_index,
            subtitle_language, subtitle_name, subtitle_index, display_mode, credits_nudges`;

export async function getShowPrefs(db: SQLiteDatabase, showKey: string): Promise<ShowPrefs> {
  const row = await db.getFirstAsync<ShowPrefsRow>(
    `SELECT ${COLUMNS} FROM show_prefs WHERE show_key = ?`,
    [showKey],
  );
  return row ? fromRow(row) : { ...EMPTY_SHOW_PREFS };
}

export async function getAllShowPrefs(
  db: SQLiteDatabase,
): Promise<{ key: string; prefs: ShowPrefs }[]> {
  const rows = await db.getAllAsync<ShowPrefsRow & { show_key: string }>(
    `SELECT show_key, ${COLUMNS} FROM show_prefs ORDER BY show_key`,
  );
  return rows.map((row) => ({ key: row.show_key, prefs: fromRow(row) }));
}

function fromRow(row: ShowPrefsRow): ShowPrefs {
  return {
    introSec: row.intro_sec,
    introStartSec: row.intro_start_sec,
    creditsSec: row.credits_sec,
    rate: row.rate,
    audio: readTrack(row.audio_language, row.audio_name, row.audio_index),
    subtitle: row.subtitle_language === EMBEDDED_SUBTITLE_OFF
      ? 'off'
      : readTrack(row.subtitle_language, row.subtitle_name, row.subtitle_index),
    displayMode: row.display_mode,
    creditsNudges: row.credits_nudges,
  };
}

export async function patchShowPrefs(
  db: SQLiteDatabase,
  showKey: string,
  patch: ShowPrefsPatch,
  nowMs: number,
): Promise<void> {
  const columns: string[] = [];
  const values: (string | number | null)[] = [];

  function addColumns(fields: Record<string, string | number | null>) {
    columns.push(...Object.keys(fields));
    values.push(...Object.values(fields));
  }

  if (patch.introSec !== undefined) addColumns({ intro_sec: patch.introSec });
  if (patch.introStartSec !== undefined) addColumns({ intro_start_sec: patch.introStartSec });
  if (patch.creditsSec !== undefined) addColumns({ credits_sec: patch.creditsSec });
  if (patch.rate !== undefined) addColumns({ rate: patch.rate });
  if (patch.audio !== undefined) {
    addColumns({
      audio_language: patch.audio?.language ?? null,
      audio_name: patch.audio?.name ?? null,
      audio_index: patch.audio?.index ?? null,
    });
  }
  if (patch.subtitle !== undefined) {
    const track = patch.subtitle === 'off' ? null : patch.subtitle;
    addColumns({
      subtitle_language: patch.subtitle === 'off' ? EMBEDDED_SUBTITLE_OFF : track?.language ?? null,
      subtitle_name: track?.name ?? null,
      subtitle_index: track?.index ?? null,
    });
  }
  if (patch.displayMode !== undefined) addColumns({ display_mode: patch.displayMode });
  addColumns({ updated_at: nowMs });

  await db.runAsync(
    `INSERT INTO show_prefs (show_key, ${columns.join(', ')})
     VALUES (?, ${columns.map(() => '?').join(', ')})
     ON CONFLICT(show_key) DO UPDATE SET
       ${columns.map((column) => `${column} = excluded.${column}`).join(', ')}`,
    [showKey, ...values],
  );
}

export async function incrementCreditsNudges(
  db: SQLiteDatabase,
  showKey: string,
  nowMs: number,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO show_prefs (show_key, credits_nudges, updated_at)
     VALUES (?, 1, ?)
     ON CONFLICT(show_key) DO UPDATE SET
       credits_nudges = credits_nudges + 1,
       updated_at = excluded.updated_at`,
    [showKey, nowMs],
  );
}

export async function clearShowPrefs(db: SQLiteDatabase, showKey: string): Promise<void> {
  await db.runAsync('DELETE FROM show_prefs WHERE show_key = ?', [showKey]);
}
