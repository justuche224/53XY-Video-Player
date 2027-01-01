import type { SQLiteDatabase } from 'expo-sqlite';

import type { Backup, BackupPlaylist, BackupProgress, BackupShow, BackupVideo } from '@/backup/format';
import { findSameFile, type KnownVideo } from '@/library/reconcile';
import { shouldResume } from '@/player/resume';
import { getManualGroupsMap } from './manual-groups-repo';
import { getProgressMap } from './progress-repo';
import { getKnownVideos } from './reconcile-repo';
import { getAllShowPrefs, patchShowPrefs, type ShowPrefsPatch } from './show-prefs-repo';

interface SavedVideoRow {
  id: string;
  filename: string;
  duration_ms: number | null;
  folder: string | null;
  group_name: string | null;
  last_played_at: number | null;
  position_ms: number;
  percent: number;
  completed: number;
  display_mode: string | null;
  subtitle_uri: string | null;
  subtitle_delay_ms: number;
  embedded_subtitle_id: string | null;
  subtitle_user_set: number;
}

/** Everything the user did, including what is saved about files that are gone. */
export async function collectBackup(
  db: SQLiteDatabase,
  installId: string,
  nowMs: number,
): Promise<Backup> {
  const rows = await db.getAllAsync<SavedVideoRow>(
    `SELECT v.id, v.filename, v.duration_ms, v.folder, g.group_name,
            p.last_played_at, p.position_ms, p.percent, p.completed, p.display_mode,
            p.subtitle_uri, p.subtitle_delay_ms, p.embedded_subtitle_id, p.subtitle_user_set
       FROM videos v
       LEFT JOIN watch_progress p ON p.video_id = v.id
       LEFT JOIN manual_groups g ON g.video_id = v.id
      WHERE p.video_id IS NOT NULL
         OR g.video_id IS NOT NULL
         OR EXISTS (SELECT 1 FROM playlist_items i WHERE i.video_id = v.id)
      ORDER BY v.id`,
  );
  const positions = new Map(rows.map((row, index) => [row.id, index]));

  const playlists = await db.getAllAsync<{
    id: string; name: string; created_at: number; updated_at: number;
  }>('SELECT id, name, created_at, updated_at FROM playlists ORDER BY created_at');
  const items = await db.getAllAsync<{ playlist_id: string; video_id: string }>(
    'SELECT playlist_id, video_id FROM playlist_items ORDER BY playlist_id, sort_order',
  );

  return {
    installId,
    createdAt: nowMs,
    videos: rows.map((row) => ({
      filename: row.filename,
      durationMs: row.duration_ms,
      folder: row.folder ?? '',
      group: row.group_name,
      progress: row.last_played_at === null ? null : {
        positionMs: row.position_ms,
        percent: row.percent,
        completed: row.completed === 1,
        lastPlayedAt: row.last_played_at,
        displayMode: row.display_mode,
        subtitleUri: row.subtitle_uri,
        subtitleDelayMs: row.subtitle_delay_ms,
        embeddedSubtitleId: row.embedded_subtitle_id,
        subtitleUserSet: row.subtitle_user_set === 1,
      },
    })),
    playlists: playlists.map((playlist) => ({
      id: playlist.id,
      name: playlist.name,
      createdAt: playlist.created_at,
      updatedAt: playlist.updated_at,
      items: items
        .filter((item) => item.playlist_id === playlist.id)
        .map((item) => positions.get(item.video_id)!),
    })),
    shows: await getAllShowPrefs(db),
  };
}

/** How much a restore actually added. */
export interface RestoreResult {
  videos: number;
  playlists: number;
  shows: number;
}

/**
 * Adds what the backup knows and this phone does not; nothing here is removed
 * or rolled back, and restoring twice is the same as restoring once. Videos
 * that are not on this phone are remembered as missing, so what is saved about
 * them comes back with the file (see planReconcile).
 */
export async function restoreBackup(
  db: SQLiteDatabase,
  backup: Backup,
  nowMs: number,
): Promise<RestoreResult> {
  const result: RestoreResult = { videos: 0, playlists: 0, shows: 0 };
  const known = await getKnownVideos(db);
  // Prefer a file that is really here over one that is only remembered.
  known.sort((a, b) => Number(a.missingSince !== null) - Number(b.missingSince !== null));

  await db.withTransactionAsync(async () => {
    const ids: string[] = [];
    for (const [index, saved] of backup.videos.entries()) {
      ids.push(await findOrRemember(db, known, saved, index, nowMs));
    }
    result.videos = await restoreVideos(db, backup.videos, ids);
    result.playlists = await restorePlaylists(db, backup.playlists, ids, nowMs);
    result.shows = await restoreShows(db, backup.shows, nowMs);
  });
  return result;
}

async function findOrRemember(
  db: SQLiteDatabase,
  known: KnownVideo[],
  saved: BackupVideo,
  index: number,
  nowMs: number,
): Promise<string> {
  const match = findSameFile(saved, known);
  if (match) return match.id;

  const video: KnownVideo = {
    id: `gone:backup:${nowMs}:${index}`,
    uri: `file://${saved.folder}/${saved.filename}`,
    filename: saved.filename,
    durationMs: saved.durationMs,
    folder: saved.folder,
    width: null,
    height: null,
    thumbUri: null,
    createdAt: null,
    modifiedAt: null,
    missingSince: nowMs,
  };
  await db.runAsync(
    `INSERT INTO videos (id, uri, filename, duration_ms, folder, first_seen_at, missing_since)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [video.id, video.uri, video.filename, video.durationMs, video.folder, nowMs, nowMs],
  );
  known.push(video);
  return video.id;
}

async function restoreVideos(
  db: SQLiteDatabase,
  videos: BackupVideo[],
  ids: string[],
): Promise<number> {
  const progress = await getProgressMap(db);
  const groups = await getManualGroupsMap(db);
  const changed = new Set<string>();

  for (const [index, { progress: saved, group }] of videos.entries()) {
    const id = ids[index];
    const current = progress.get(id);
    if (saved && (!current || saved.lastPlayedAt > current.lastPlayedAt)) {
      const merged = { ...saved, completed: saved.completed || current?.completed === true };
      await writeProgress(db, id, merged);
      progress.set(id, merged);
      changed.add(id);
    } else if (saved && current) {
      // A moment of playing since is no reason to lose the place in the backup.
      const onlyOpened = !current.completed && !shouldResume(current.positionMs, current.percent);
      const place = onlyOpened && shouldResume(saved.positionMs, saved.percent) ? saved : current;
      const completed = current.completed || saved.completed;
      if (place !== current || completed !== current.completed) {
        await db.runAsync(
          'UPDATE watch_progress SET position_ms = ?, percent = ?, completed = ? WHERE video_id = ?',
          [place.positionMs, place.percent, completed ? 1 : 0, id],
        );
        progress.set(id, { ...current, positionMs: place.positionMs, percent: place.percent, completed });
        changed.add(id);
      }
    }
    if (group !== null && !groups.has(id)) {
      await db.runAsync('INSERT INTO manual_groups (video_id, group_name) VALUES (?, ?)', [id, group]);
      groups.set(id, group);
      changed.add(id);
    }
  }
  return changed.size;
}

async function writeProgress(db: SQLiteDatabase, id: string, p: BackupProgress): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO watch_progress
       (video_id, position_ms, percent, completed, last_played_at, display_mode,
        subtitle_uri, subtitle_delay_ms, embedded_subtitle_id, subtitle_user_set)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, p.positionMs, p.percent, p.completed ? 1 : 0, p.lastPlayedAt, p.displayMode,
      p.subtitleUri, p.subtitleDelayMs, p.embeddedSubtitleId, p.subtitleUserSet ? 1 : 0,
    ],
  );
}

async function restorePlaylists(
  db: SQLiteDatabase,
  playlists: BackupPlaylist[],
  ids: string[],
  nowMs: number,
): Promise<number> {
  const existing = await db.getAllAsync<{ id: string; name: string }>('SELECT id, name FROM playlists');
  let changed = 0;

  for (const saved of playlists) {
    const sameName = (p: { name: string }) => p.name.toLowerCase() === saved.name.toLowerCase();
    let target = existing.find((p) => p.id === saved.id) ?? existing.find(sameName);
    let added = false;
    if (!target) {
      target = { id: saved.id, name: saved.name };
      await db.runAsync(
        'INSERT INTO playlists (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)',
        [saved.id, saved.name, saved.createdAt, saved.updatedAt],
      );
      existing.push(target);
      added = true;
    }

    const rows = await db.getAllAsync<{ video_id: string; sort_order: number }>(
      'SELECT video_id, sort_order FROM playlist_items WHERE playlist_id = ?',
      [target.id],
    );
    const present = new Set(rows.map((row) => row.video_id));
    let order = Math.max(-1, ...rows.map((row) => row.sort_order));
    for (const index of saved.items) {
      const videoId = ids[index];
      if (present.has(videoId)) continue;
      await db.runAsync(
        `INSERT INTO playlist_items (id, playlist_id, video_id, sort_order, added_at)
         VALUES (lower(hex(randomblob(16))), ?, ?, ?, ?)`,
        [target.id, videoId, ++order, nowMs],
      );
      present.add(videoId);
      added = true;
    }
    if (added) changed++;
  }
  return changed;
}

async function restoreShows(db: SQLiteDatabase, shows: BackupShow[], nowMs: number): Promise<number> {
  const existing = new Map((await getAllShowPrefs(db)).map((show) => [show.key, show.prefs]));
  let changed = 0;

  for (const { key, prefs: saved } of shows) {
    const current = existing.get(key);
    const patch: ShowPrefsPatch = {};
    // Start and length describe one mark; half of each would skip a scene.
    if ((current?.introSec ?? current?.introStartSec ?? null) === null) {
      if (saved.introSec !== null) patch.introSec = saved.introSec;
      if (saved.introStartSec !== null) patch.introStartSec = saved.introStartSec;
    }
    if ((current?.creditsSec ?? null) === null && saved.creditsSec !== null) patch.creditsSec = saved.creditsSec;
    if ((current?.rate ?? null) === null && saved.rate !== null) patch.rate = saved.rate;
    if ((current?.audio ?? null) === null && saved.audio !== null) patch.audio = saved.audio;
    if ((current?.subtitle ?? null) === null && saved.subtitle !== null) patch.subtitle = saved.subtitle;
    if ((current?.displayMode ?? null) === null && saved.displayMode !== null) patch.displayMode = saved.displayMode;
    if (Object.keys(patch).length === 0) continue;
    await patchShowPrefs(db, key, patch, nowMs);
    changed++;
  }
  return changed;
}
