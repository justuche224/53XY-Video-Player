import type { SQLiteDatabase } from 'expo-sqlite';
import type { ProgressWrite } from '@/player/progress-writer';

export interface ProgressEntry {
  positionMs: number;
  percent: number;
  /**
   * Reached the end at least once (or was marked played). Sticky: unlike
   * `percent`, re-watching does not clear it — only Mark as unplayed, which
   * deletes the row outright.
   */
  completed: boolean;
  lastPlayedAt: number;
}
export type ProgressMap = Map<string, ProgressEntry>;

interface ProgressRow {
  video_id: string;
  position_ms: number;
  percent: number;
  completed: number;
  last_played_at: number;
}

export async function getProgressForVideo(
  db: SQLiteDatabase,
  videoId: string,
): Promise<ProgressEntry | null> {
  const r = await db.getFirstAsync<ProgressRow>(
    'SELECT video_id, position_ms, percent, completed, last_played_at FROM watch_progress WHERE video_id = ?',
    [videoId],
  );
  if (!r) return null;
  return {
    positionMs: r.position_ms,
    percent: r.percent,
    completed: r.completed === 1,
    lastPlayedAt: r.last_played_at,
  };
}

export async function getProgressMap(db: SQLiteDatabase): Promise<ProgressMap> {
  const rows = await db.getAllAsync<ProgressRow>(
    'SELECT video_id, position_ms, percent, completed, last_played_at FROM watch_progress',
  );
  const map: ProgressMap = new Map();
  for (const r of rows) {
    map.set(r.video_id, {
      positionMs: r.position_ms,
      percent: r.percent,
      completed: r.completed === 1,
      lastPlayedAt: r.last_played_at,
    });
  }
  return map;
}

export async function upsertProgress(
  db: SQLiteDatabase,
  videoId: string,
  w: ProgressWrite,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO watch_progress (video_id, position_ms, percent, completed, last_played_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(video_id) DO UPDATE SET
       position_ms = excluded.position_ms,
       percent = excluded.percent,
       -- Sticky: re-watching a finished video walks percent back to ~0, and
       -- taking excluded.completed here would erase the fact that it was ever
       -- watched on the very first write of the replay. Mark as unplayed
       -- (which deletes the row) is the only way back.
       completed = MAX(watch_progress.completed, excluded.completed),
       last_played_at = excluded.last_played_at`,
    [videoId, w.positionMs, w.percent, w.completed ? 1 : 0, w.lastPlayedAt],
  );
}

const DELETE_CHUNK_SIZE = 500;

export async function deleteProgressByIds(db: SQLiteDatabase, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const runChunks = async () => {
    for (let i = 0; i < ids.length; i += DELETE_CHUNK_SIZE) {
      const chunk = ids.slice(i, i + DELETE_CHUNK_SIZE);
      const placeholders = chunk.map(() => '?').join(',');
      await db.runAsync(`DELETE FROM watch_progress WHERE video_id IN (${placeholders})`, chunk);
    }
  };
  if (ids.length <= DELETE_CHUNK_SIZE) {
    await runChunks();
  } else {
    await db.withTransactionAsync(runChunks);
  }
}

export async function setVideosPlayedState(
  db: SQLiteDatabase,
  ids: string[],
  played: boolean,
  nowMs: number
): Promise<void> {
  if (ids.length === 0) return;
  
  if (!played) {
    // To mark as unplayed, we just delete their progress entries
    await deleteProgressByIds(db, ids);
    return;
  }
  
  // Mark as played: percent = 1, completed = 1, position_ms = duration?
  // We don't have duration directly here. We can just set percent = 1, position = 0 (or leave it as is).
  // The UI mostly relies on percent and completed flags.
  const statements = ids.map((id) => ({
    $id: id,
    $nowMs: nowMs,
  }));
  
  // SQLite doesn't easily support batch INSERT...ON CONFLICT with dynamic multiple rows 
  // without a loop or a specific string builder. We can use a transaction for safety.
  await db.withTransactionAsync(async () => {
    for (const stmt of statements) {
      await db.runAsync(
        `INSERT INTO watch_progress (video_id, position_ms, percent, completed, last_played_at)
         VALUES (?, 0, 1, 1, ?)
         ON CONFLICT(video_id) DO UPDATE SET
           percent = 1,
           completed = 1,
           last_played_at = ?`,
        [stmt.$id, stmt.$nowMs, stmt.$nowMs]
      );
    }
  });
}

export async function getDisplayMode(
  db: SQLiteDatabase,
  videoId: string,
): Promise<string | null> {
  const row = await db.getFirstAsync<{ display_mode: string | null }>(
    'SELECT display_mode FROM watch_progress WHERE video_id = ?',
    [videoId],
  );
  return row?.display_mode ?? null;
}

// Upsert: a fresh video may have no progress row yet (last_played_at is NOT
// NULL, hence nowMs). Progress writes name their columns in ON CONFLICT, so
// they never clobber display_mode and vice versa.
export async function setDisplayMode(
  db: SQLiteDatabase,
  videoId: string,
  mode: string | null,
  nowMs: number,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO watch_progress (video_id, position_ms, percent, completed, last_played_at, display_mode)
     VALUES (?, 0, 0, 0, ?, ?)
     ON CONFLICT(video_id) DO UPDATE SET display_mode = excluded.display_mode`,
    [videoId, nowMs, mode],
  );
}

export interface SubtitlePrefs {
  /** file:// URI of the external subtitle, or null when none is chosen. */
  uri: string | null;
  /** Positive = subtitles appear later. */
  delayMs: number;
}

export async function getSubtitlePrefs(
  db: SQLiteDatabase,
  videoId: string,
): Promise<SubtitlePrefs> {
  const row = await db.getFirstAsync<{
    subtitle_uri: string | null;
    subtitle_delay_ms: number | null;
  }>('SELECT subtitle_uri, subtitle_delay_ms FROM watch_progress WHERE video_id = ?', [videoId]);
  return { uri: row?.subtitle_uri ?? null, delayMs: row?.subtitle_delay_ms ?? 0 };
}

// Upsert with the same shape as setDisplayMode: a fresh video may have no
// progress row yet. Naming only the subtitle columns in ON CONFLICT keeps
// progress writes and subtitle writes from clobbering each other.
export async function setSubtitlePrefs(
  db: SQLiteDatabase,
  videoId: string,
  uri: string | null,
  delayMs: number,
  nowMs: number,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO watch_progress (video_id, position_ms, percent, completed, last_played_at, subtitle_uri, subtitle_delay_ms)
     VALUES (?, 0, 0, 0, ?, ?, ?)
     ON CONFLICT(video_id) DO UPDATE SET
       subtitle_uri = excluded.subtitle_uri,
       subtitle_delay_ms = excluded.subtitle_delay_ms`,
    [videoId, nowMs, uri, delayMs],
  );
}

// Same upsert shape as setSubtitlePrefs, but names only subtitle_delay_ms in
// ON CONFLICT. useSubtitles debounces delay-slider writes through this path
// specifically because the per-video reset effect briefly sets its `active`
// state to null while restoring prefs for a freshly-selected video — a delay
// change landing in that window must not overwrite a still-loading (or
// already-remembered) subtitle_uri with NULL, which setSubtitlePrefs(uri:
// null, ...) would do.
export async function setSubtitleDelay(
  db: SQLiteDatabase,
  videoId: string,
  delayMs: number,
  nowMs: number,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO watch_progress (video_id, position_ms, percent, completed, last_played_at, subtitle_delay_ms)
     VALUES (?, 0, 0, 0, ?, ?)
     ON CONFLICT(video_id) DO UPDATE SET
       subtitle_delay_ms = excluded.subtitle_delay_ms`,
    [videoId, nowMs, delayMs],
  );
}

/**
 * Sentinel persisted in `embedded_subtitle_id` when the user explicitly turns
 * embedded subtitles off, distinguishing deliberate "Off" from `NULL` ("never
 * configured", which auto-selects the first available track).
 */
export const EMBEDDED_SUBTITLE_OFF = '__off__';

/**
 * Returns the persisted embedded-subtitle track id for a video,
 * `EMBEDDED_SUBTITLE_OFF` when explicitly turned off, or `null` when the user
 * has never configured one.
 */
export async function getEmbeddedSubtitleId(
  db: SQLiteDatabase,
  videoId: string,
): Promise<string | null> {
  const row = await db.getFirstAsync<{ embedded_subtitle_id: string | null }>(
    'SELECT embedded_subtitle_id FROM watch_progress WHERE video_id = ?',
    [videoId],
  );
  return row?.embedded_subtitle_id ?? null;
}

export async function getEmbeddedSubtitleChoice(
  db: SQLiteDatabase,
  videoId: string,
): Promise<{ id: string | null; userSet: boolean }> {
  const row = await db.getFirstAsync<{
    embedded_subtitle_id: string | null;
    subtitle_user_set: number;
  }>(
    'SELECT embedded_subtitle_id, subtitle_user_set FROM watch_progress WHERE video_id = ?',
    [videoId],
  );
  return { id: row?.embedded_subtitle_id ?? null, userSet: row?.subtitle_user_set === 1 };
}

// Keep the embedded choice and its provenance together in a single upsert.
export async function setEmbeddedSubtitleId(
  db: SQLiteDatabase,
  videoId: string,
  trackId: string | null,
  nowMs: number,
  userSet = false,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO watch_progress (
       video_id, position_ms, percent, completed, last_played_at, embedded_subtitle_id, subtitle_user_set
     )
     VALUES (?, 0, 0, 0, ?, ?, ?)
     ON CONFLICT(video_id) DO UPDATE SET
       embedded_subtitle_id = excluded.embedded_subtitle_id,
       subtitle_user_set = excluded.subtitle_user_set`,
    [videoId, nowMs, trackId, userSet ? 1 : 0],
  );
}
