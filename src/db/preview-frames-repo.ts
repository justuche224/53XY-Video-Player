import type { SQLiteDatabase } from 'expo-sqlite';

interface PreviewFrameRow {
  idx: number;
  time_ms: number;
  uri: string;
}

export interface PreviewFrame {
  timeMs: number;
  uri: string;
}

/** Completed frames for a video, keyed by slot index, with capture times. */
export async function getPreviewFrames(
  db: SQLiteDatabase,
  videoId: string,
): Promise<Map<number, PreviewFrame>> {
  const rows = await db.getAllAsync<PreviewFrameRow>(
    'SELECT idx, time_ms, uri FROM preview_frames WHERE video_id = ?',
    [videoId],
  );
  const map = new Map<number, PreviewFrame>();
  for (const r of rows) map.set(r.idx, { timeMs: r.time_ms, uri: r.uri });
  return map;
}

export async function insertPreviewFrame(
  db: SQLiteDatabase,
  videoId: string,
  idx: number,
  timeMs: number,
  uri: string,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO preview_frames (video_id, idx, time_ms, uri)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(video_id, idx) DO UPDATE SET uri = excluded.uri, time_ms = excluded.time_ms`,
    [videoId, idx, timeMs, uri],
  );
}

const DELETE_CHUNK_SIZE = 500;

export async function deletePreviewFramesByIds(
  db: SQLiteDatabase,
  ids: string[],
): Promise<void> {
  if (ids.length === 0) return;
  const runChunks = async () => {
    for (let i = 0; i < ids.length; i += DELETE_CHUNK_SIZE) {
      const chunk = ids.slice(i, i + DELETE_CHUNK_SIZE);
      const placeholders = chunk.map(() => '?').join(',');
      await db.runAsync(`DELETE FROM preview_frames WHERE video_id IN (${placeholders})`, chunk);
    }
  };
  if (ids.length <= DELETE_CHUNK_SIZE) {
    await runChunks();
  } else {
    await db.withTransactionAsync(runChunks);
  }
}
