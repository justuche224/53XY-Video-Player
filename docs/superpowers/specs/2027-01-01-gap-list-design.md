# The gap list: built-in subtitles, chapters, lasting history, small fixes — design

Date: 2027-01-01 · Status: approved as a list; details below are the builder's calls · Migration v17 · Needs a rebuild

## Intent

The owner asked what was still missing and approved the whole list. Three parts
came from measuring their phone: all 70 MKVs carry built-in subtitles, which
ignore the subtitle settings; 36 MKVs already say where the credits start and 16
say where the intro is; and watch history disappears whenever a scan misses a file.

## Goals

1. Built-in subtitles use the app's subtitle settings and move out of the way like
   loaded ones.
2. Skip Intro and the next-episode card work without marking when an MKV has chapters.
3. Watch history, playlist spots and custom groups survive a missing file, a
   re-download and a new phone.
4. Small fixes: headphones, autoplay in picture-in-picture, exact Moment frames,
   playback errors, code files, 1.25× and 1.75×.
5. Search finds episodes by name. A "free up space" list of watched videos by size.

## Non-goals

- Delay and line search for built-in subtitles. Both still need a loaded file.
- Our own subtitle styling in picture-in-picture. Android's plain version stays.
- Chapters in MP4 files, a chapter list, skipping recaps.
- A software audio decoder. Backing up app settings (theme, filters, folders).
- Autoplay in background-audio mode. Not advancing off-screen is a deliberate choice.

## Anti-goals

- Losing or overwriting history. When in doubt, keep it and hide it.
- Skipping a scene after the credits.
- Marking an episode watched that wasn't.

## Design

### 1. Built-in subtitles

Android's player view draws them today. A new native prop, `hidesTextSubtitles`,
hides that view. Native code shows it again in picture-in-picture, where React
can't draw, and for image subtitles, which have no text to redraw. Both are
decided natively because prop changes don't reach the screen in PiP.

The line on screen already reaches JS (`subtitleCueChange`). A small component
holds it in its own state, so the player screen doesn't re-render per line, and
passes it to the existing `SubtitleOverlay`. It sits outside the zoomed layer,
so Crop can't cut it off.

Limit: a line the file places at the top is shown at the bottom, as loaded files do.

### 2. Chapters

`src/chapters/` reads the chapter list straight from the MKV: the header, the seek
index, then the chapter block. It never scans the file. It runs on open and keeps
nothing in the database.

- **Intro:** the whole name must be a known one (`Intro`, `Opening`, `Main Titles`…),
  5 s to 3 min long, starting in the first half. The length cap matters: three files
  label a 22-minute chapter `Main Titles`.
- **Credits:** a known name in the second half, with only credits or a preview after
  it. If anything else follows, that scene would be skipped, so there is no mark,
  and the show's own credits mark is not used for that episode either.
- **Who wins:** the file's own times beat the show's mark, because they are exact for
  that episode. `Off` beats both. The show sheet says when an episode has its own times.
- Credits apply to shows only, the same as a marked one. No nudge to mark credits
  when the file already has them.

### 3. Lasting history

**Missing files are hidden, not deleted.** `videos.missing_since` is NULL for a file
the last scan saw. Every screen reads only those. Each scan, in one transaction:

1. If a known id now belongs to a different file, the old row moves to a parked id
   first, so its history can't land on a stranger. A file that is exactly where and
   as it was wins over its id. Otherwise a move or rename has to keep the length
   (±0.1 s) and the file time, or leave nothing at the old path.
2. New and changed rows are written. A file that came back is unhidden.
3. Rows the scan didn't see are marked missing.
4. A missing row whose filename and length match a file on the phone (±1 s in the
   same folder, ±0.1 s elsewhere) hands over its progress, playlist spots, group,
   Moments and first-seen date. A name without a title, like `S01E01.mkv`, only
   matches elsewhere when the nearest named folder is the same.
5. Rows missing for 30 days with nothing saved are deleted.

On a merge, the newer session wins and "watched" stays watched. Thumbnails and preview
frames of missing files are still deleted. Deleting inside the app keeps history too,
which is what makes the free-up-space screen safe.

Up Next counts hidden episodes as watched, so deleting what you've seen doesn't drop
the show from the shelf. They also keep the last episode left part of its show, with
the show's speed, audio, subtitles and marks.

**Backup.** `53XY/library-backup.json` in shared storage holds history, playlists,
groups and show settings, keyed by filename and length. It is written at most once a
day after a scan, or on `Back up now`. It needs All files access, as Moments does.
The dev and preview apps keep their own (`library-backup-dev.json`, `-preview.json`).

- The file records which install wrote it. Automatic backups never replace another
  install's file; that needs a restore or an explicit `Back up now`, and the page says
  daily backups are paused until then.
- Android backs app data up by itself and can put an older copy of the database back
  after a reinstall. When the file is newer than the same library, the library takes
  the difference back before the file is replaced.
- Restore only adds. A video not on the phone is added as missing and picks its
  history up when the file arrives. Restoring twice changes nothing. A video opened
  for a moment since the backup gets its saved position back.

### 4. Small fixes

- **Headphones:** ExoPlayer's own "becoming noisy" handling.
- **Autoplay in PiP:** no countdown, because JS timers are frozen there. The next
  episode replaces the file inside the same player, because a new player could never
  be attached to the view. The sleep timer is also checked against the clock there.
- **Moments:** read the live position when the button is tapped.
- **Playback errors:** a card with the reason, `Try again`, and `Play next` when there
  is one.
- **Code files:** a `.ts`/`.mts`/`.m2ts` with no duration is skipped unless its bytes
  look like a video stream.
- **Speed:** 1 → 1.25 → 1.5 → 1.75 → 2 → 0.5.
- **Quick exit:** leaving before the saved position has loaded no longer overwrites it.

### 5. Search and free up space

- Search also matches file names, ignoring dots and underscores, and lists matching
  episodes under the shows. A show found by title isn't repeated per episode.
- Settings → Storage & backup → Free up space: watched videos, largest first, with a
  running total. Deleting uses the existing confirmation.

## Approaches considered

- **Subtitles:** restyling Android's own view was the alternative. It can't reproduce
  the app's look or move with the controls without a second set of rules in Kotlin.
- **Chapters:** a native reader, or a database table. The TS reader is testable here
  and reads a few KB, so neither earns its cost.
- **History:** keying everything by filename would also work, but rewrites every
  table and query. Hiding rows leaves them alone.
- **PiP autoplay:** one player for every switch would be cleaner, but changes
  foreground behavior that is already device-proven. Only PiP takes the new path.
