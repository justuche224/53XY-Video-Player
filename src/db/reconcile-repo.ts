import type { SQLiteDatabase } from 'expo-sqlite';

import { MISSING_KEEP_MS, planReconcile, type KnownVideo } from '@/library/reconcile';
import type { LibraryVideo } from '@/library/types';
import { fromVideoRow, toVideoRow, type VideoRow } from './video-row';

/** Every video the library remembers, including files that are not on the phone now. */
export async function getKnownVideos(db: SQLiteDatabase): Promise<KnownVideo[]> {
  const rows = await db.getAllAsync<VideoRow & { missing_since: number | null }>(
    'SELECT * FROM videos',
  );
  return rows.map((row) => ({ ...fromVideoRow(row), missingSince: row.missing_since }));
}

export interface ReconcileResult {
  /** Ids whose thumbnail and preview files no longer belong to anything on screen. */
  staleImageIds: string[];
}

/**
 * Brings the library in line with a device scan without forgetting anything the
 * user did: files that are gone are hidden, not deleted. See planReconcile for
 * the rules. Writes only what changed, so a normal scan holds no transaction.
 */
export async function reconcileLibrary(
  db: SQLiteDatabase,
  scanned: LibraryVideo[],
  nowMs: number,
): Promise<ReconcileResult> {
  const known = await getKnownVideos(db);
  const plan = planReconcile(known, scanned, nowMs);
  const expired = known.some(
    (v) => v.missingSince !== null && nowMs - v.missingSince >= MISSING_KEEP_MS,
  );
  const nothingToDo =
    !expired && [plan.park, plan.save, plan.missing, plan.relink].every((list) => list.length === 0);
  if (nothingToDo) return { staleImageIds: [] };

  await db.withTransactionAsync(async () => {
    for (const { id, parkedId } of plan.park) {
      await db.runAsync(
        `INSERT INTO videos
           (id, uri, filename, duration_ms, width, height, folder, modified_at, created_at, first_seen_at, missing_since)
         SELECT ?, uri, filename, duration_ms, width, height, folder, modified_at, created_at, first_seen_at, ?
           FROM videos WHERE id = ?`,
        [parkedId, nowMs, id],
      );
      await moveSavedData(db, id, parkedId);
      await db.runAsync('DELETE FROM videos WHERE id = ?', [id]);
    }
    for (const video of plan.save) await saveVideo(db, video, nowMs);
    for (const id of plan.missing) {
      await db.runAsync(
        `UPDATE videos
            SET missing_since = ?, thumb_uri = NULL, thumb_version = 0, thumb_attempts = 0, thumb_time_ms = NULL
          WHERE id = ?`,
        [nowMs, id],
      );
    }
    for (const { from, to } of plan.relink) {
      await moveSavedData(db, from, to.id);
      await db.runAsync('UPDATE moments SET video_uri = ? WHERE video_id = ?', [to.uri, to.id]);
      await db.runAsync(
        `UPDATE videos
            SET first_seen_at = MIN(first_seen_at, (SELECT first_seen_at FROM videos WHERE id = ?))
          WHERE id = ?`,
        [from, to.id],
      );
      // Cascades away any playlist or group row the new id already had.
      await db.runAsync('DELETE FROM videos WHERE id = ?', [from]);
    }
    await db.runAsync(
      `DELETE FROM videos
        WHERE missing_since <= ?
          AND NOT EXISTS (SELECT 1 FROM watch_progress p WHERE p.video_id = videos.id)
          AND NOT EXISTS (SELECT 1 FROM playlist_items i WHERE i.video_id = videos.id)
          AND NOT EXISTS (SELECT 1 FROM manual_groups g WHERE g.video_id = videos.id)`,
      [nowMs - MISSING_KEEP_MS],
    );
  });

  return { staleImageIds: [...plan.park.map((p) => p.id), ...plan.missing] };
}

async function saveVideo(db: SQLiteDatabase, video: LibraryVideo, nowMs: number): Promise<void> {
  const r = toVideoRow(video);
  await db.runAsync(
    `INSERT INTO videos
       (id, uri, filename, duration_ms, width, height, folder, modified_at, created_at, first_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       uri = excluded.uri,
       filename = excluded.filename,
       duration_ms = excluded.duration_ms,
       width = excluded.width,
       height = excluded.height,
       folder = excluded.folder,
       modified_at = excluded.modified_at,
       created_at = excluded.created_at,
       missing_since = NULL`,
    [r.id, r.uri, r.filename, r.duration_ms, r.width, r.height, r.folder, r.modified_at, r.created_at, nowMs],
  );
}

/**
 * Re-points everything the user saved about one video at another. Both rows
 * must exist. Where the target already has its own, the target keeps its
 * playlist place and group, and the newer watch session wins.
 */
async function moveSavedData(db: SQLiteDatabase, from: string, to: string): Promise<void> {
  const rows = await db.getAllAsync<{ video_id: string; completed: number }>(
    `SELECT video_id, completed FROM watch_progress
      WHERE video_id IN (?, ?) ORDER BY last_played_at DESC, video_id = ? DESC`,
    [from, to, to],
  );
  if (rows.length === 2) {
    const [newer, older] = rows;
    // Watched is sticky everywhere else, so it survives the merge as well.
    if (older.completed === 1 && newer.completed !== 1) {
      await db.runAsync('UPDATE watch_progress SET completed = 1 WHERE video_id = ?', [newer.video_id]);
    }
    await db.runAsync('DELETE FROM watch_progress WHERE video_id = ?', [older.video_id]);
  }
  await db.runAsync('UPDATE watch_progress SET video_id = ? WHERE video_id = ?', [to, from]);
  await db.runAsync('UPDATE OR IGNORE playlist_items SET video_id = ? WHERE video_id = ?', [to, from]);
  await db.runAsync('UPDATE OR IGNORE manual_groups SET video_id = ? WHERE video_id = ?', [to, from]);
  await db.runAsync('UPDATE moments SET video_id = ? WHERE video_id = ?', [to, from]);
}
