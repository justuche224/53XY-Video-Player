import type { Migration } from './migrate';

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    up: `
      CREATE TABLE IF NOT EXISTS videos (
        id TEXT PRIMARY KEY NOT NULL,
        uri TEXT NOT NULL,
        filename TEXT NOT NULL,
        duration_ms INTEGER,
        size_bytes INTEGER,
        width INTEGER,
        height INTEGER,
        folder TEXT,
        modified_at INTEGER,
        created_at INTEGER
      );
      CREATE TABLE IF NOT EXISTS watch_progress (
        video_id TEXT PRIMARY KEY NOT NULL,
        position_ms INTEGER NOT NULL DEFAULT 0,
        percent REAL NOT NULL DEFAULT 0,
        completed INTEGER NOT NULL DEFAULT 0,
        last_played_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );
    `,
  },
  {
    version: 2,
    up: `ALTER TABLE videos ADD COLUMN thumb_uri TEXT;`,
  },
  {
    version: 3,
    up: `CREATE INDEX IF NOT EXISTS idx_watch_progress_last_played
         ON watch_progress(last_played_at);`,
  },
  {
    version: 4,
    up: `
      CREATE TABLE IF NOT EXISTS playlists (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS playlist_items (
        id TEXT PRIMARY KEY NOT NULL,
        playlist_id TEXT NOT NULL,
        video_id TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        added_at INTEGER NOT NULL,
        FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
        FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_pi_playlist ON playlist_items(playlist_id, sort_order);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_pi_unique ON playlist_items(playlist_id, video_id);
    `,
  },
  {
    version: 5,
    up: `ALTER TABLE watch_progress ADD COLUMN display_mode TEXT;`,
  },
  {
    version: 6,
    up: `
      CREATE TABLE IF NOT EXISTS preview_frames (
        video_id TEXT NOT NULL,
        idx INTEGER NOT NULL,
        time_ms INTEGER NOT NULL,
        uri TEXT NOT NULL,
        PRIMARY KEY (video_id, idx)
      );
    `,
  },
  {
    version: 7,
    up: `
      ALTER TABLE videos ADD COLUMN thumb_version INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE videos ADD COLUMN thumb_attempts INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE videos ADD COLUMN thumb_time_ms INTEGER;
      UPDATE videos SET thumb_uri = NULL;
    `,
  },
  {
    version: 8,
    up: `
      CREATE TABLE IF NOT EXISTS manual_groups (
        video_id TEXT PRIMARY KEY NOT NULL,
        group_name TEXT NOT NULL,
        FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
      );
    `,
  },
  {
    version: 9,
    // Backfill the watched flag. It has existed since v1 but was overwritten
    // with excluded.completed on every progress write, so any video that was
    // re-opened after finishing lost the mark. Percent still records how far
    // the last session got, so it can reconstruct the flag one time.
    up: `UPDATE watch_progress SET completed = 1 WHERE percent >= 0.95;`,
  },
  {
    version: 10,
    up: `
      ALTER TABLE watch_progress ADD COLUMN subtitle_uri TEXT;
      ALTER TABLE watch_progress ADD COLUMN subtitle_delay_ms INTEGER NOT NULL DEFAULT 0;
    `,
  },
  {
    version: 11,
    // No FOREIGN KEY to videos, and that omission is load-bearing. When a
    // video row is finally deleted, playlist_items and manual_groups cascade
    // off it and lose their rows, which is correct for them. A moment must outlive its file — that is the whole feature —
    // so it carries its own snapshot of everything a card renders instead.
    up: `
      CREATE TABLE IF NOT EXISTS moments (
        id            TEXT PRIMARY KEY NOT NULL,
        video_id      TEXT,
        position_ms   INTEGER NOT NULL,
        created_at    INTEGER NOT NULL,
        frame_uri     TEXT,
        note          TEXT,
        title         TEXT NOT NULL,
        episode_label TEXT,
        filename      TEXT NOT NULL,
        folder        TEXT,
        video_uri     TEXT,
        duration_ms   INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_moments_created ON moments(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_moments_video ON moments(video_id, position_ms);
    `,
  },
  {
    version: 12,
    up: `ALTER TABLE watch_progress ADD COLUMN embedded_subtitle_id TEXT;`,
  },
  {
    version: 13,
    up: `CREATE INDEX IF NOT EXISTS idx_pi_video ON playlist_items(video_id);`,
  },
  {
    version: 14,
    up: `
      CREATE TABLE IF NOT EXISTS show_prefs (
        show_key          TEXT PRIMARY KEY NOT NULL,
        intro_sec         INTEGER,   -- NULL = use global; 0 = off for this show
        credits_sec       INTEGER,   -- seconds before the end where credits start
        rate              REAL,
        audio_language    TEXT,
        audio_name        TEXT,
        audio_index       INTEGER,
        subtitle_language TEXT,      -- language code, or '__off__'
        subtitle_name     TEXT,
        subtitle_index    INTEGER,
        display_mode      TEXT,
        credits_nudges    INTEGER NOT NULL DEFAULT 0,
        updated_at        INTEGER NOT NULL
      );

      ALTER TABLE watch_progress ADD COLUMN subtitle_user_set INTEGER NOT NULL DEFAULT 0;
    `,
  },
  {
    version: 15,
    up: `ALTER TABLE videos ADD COLUMN first_seen_at INTEGER NOT NULL DEFAULT 0;`,
  },
  {
    version: 16,
    // Where a show's intro starts, in seconds; NULL = not marked.
    up: `ALTER TABLE show_prefs ADD COLUMN intro_start_sec INTEGER;`,
  },
  {
    version: 17,
    // When a scan first found the file gone; NULL = on the phone. Deleting the
    // row instead used to take the watch history, playlist places and group
    // with it, even if the file was only moved or downloaded again.
    up: `ALTER TABLE videos ADD COLUMN missing_since INTEGER;`,
  },
];

export const LATEST_VERSION = 17;
