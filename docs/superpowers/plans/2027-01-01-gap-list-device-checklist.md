# Gap list device checklist

Run on a Galaxy phone on 2027-01-01 with the development build of `feat/builtin-subs-chapters-history`, over adb, using made-up 16-minute test episodes plus a few real files. Everything passed except the one box that needs a person: unplugging headphones or turning Bluetooth off.

## What the phone check found

Fixed on this branch. All three were already in the app before it:

- Pressing play or pause also hid the controls, because the tap reached the video behind the button too (since the December 20 redesign).
- The controls hid 3 seconds after they appeared, even while you were still tapping buttons.
- They also hid during a long drag on the seek bar, and took its time preview with them.

Older, not fixed:

- The `Continue` banner on Home stays while you search, so the keyboard covers the results.
- The audio list shows no tick until you have picked a language once.
- When an episode opens, the message with the show's saved settings can cover a subtitle set to `High` for a moment.

Worth knowing:

- History lists only videos that are on the phone. A deleted video leaves the list, and comes back with its position when the file does.
- The notification has play, pause and 10 seconds back or forward. It has no next or previous episode.

## First open

- [x] Library, History, `Continue watching`, playlists, groups and show settings are as they were (migration 17).
- [x] The code files that showed up as videos are gone. Any real `.ts` recording is still there.

## Next episode in picture-in-picture (the riskiest part)

- [x] Seek an episode to about 20 seconds before its end (`Cancel` the next-episode card if it shows) and swipe home. The next episode starts by itself in the small window.
- [x] Open the app again: right title, right position, that episode's subtitles and audio track, controls work.
- [x] Seek near the end and do it once more: the third episode starts too.
- [x] `Previous` goes back and plays. History shows the finished ones as watched and the current one at its own position.
- [x] It does not move on with the sleep timer on `End of video`, or with autoplay turned off.
- [x] A 5-minute sleep timer (the shortest, under custom) fades out and pauses in picture-in-picture, and with the screen off while background play is on.

## Built-in subtitles

- [x] An MKV's own subtitles follow the size, position, bold and background you picked. Change them while it plays.
- [x] They rise above the controls and above `Skip Intro`, and drop back after. Crop does not cut them off. They stay while locked.
- [x] In picture-in-picture you get Android's plain small text, and the app's style again on return. Never both at once.
- [x] Loading a subtitle file shows only the file's lines. `What did they say?` still works with built-in ones.

## Skip Intro and credits from chapters

- [x] On an MKV episode with chapters, open the show sheet. `This episode has its own times: …` says what was found. When your phone was last read, 16 files in two shows named an intro and 36 named the credits.
- [x] `Skip Intro` appears by itself when that intro starts and lands where it ends.
- [x] The next-episode card appears when the credits start, without a mark. `Cancel` keeps it away.
- [x] With Intro skip on `Off` in the show sheet, no pill appears.
- [x] A film with a credits chapter shows no card.
- [x] If you know an episode with a scene after its credits, and its chapters list both: it plays through to the end, even in a show with a credits mark. The show sheet says why.

## History that lasts

Use a video you can spare, long enough for your length filter to show it. Watch part of it, put it in a playlist and keep a copy on the computer.

- [x] Move it to another folder in the Files app, then pull to refresh: same position, still in the playlist.
- [x] Delete it, refresh, copy it back, refresh: same again.
- [x] Delete a watched episode of a show you are in the middle of: the show stays on Home with the next episode you still have.
- [x] Delete all but one episode of a show whose speed you set: the last one still opens at that speed, and the show sheet is there.

## Backup

Clearing the app's data also resets the theme, the filters and the hidden folders. They are not in this backup, so note them first. Saved Moments have their own `Restore from backup` in Settings → Player.

- [x] Settings → Storage & backup → `Back up now`: `Backed up N videos`, and the line above shows the time.
- [x] Copy `53XY/library-backup-dev.json` somewhere safe (the dev app has its own file), then clear the app's data in Android settings and open it again. History offers `Restore a backup`.
- [x] The page says daily backups are paused, and `Back up now` first warns that the file is from another install. Cancel it.
- [x] `Restore from backup` brings back history, playlists, groups and show settings. Doing it twice changes nothing.

## Free up space

This deletes the real files.

- [x] Settings → Storage & backup → `Free up space` lists only videos you finished, largest first, with nothing selected.
- [x] Select one you can spare. The button shows the count and size. After confirming, the file is gone and its history is still there.

## Search

- [x] Part of an episode's name lists it under `Episodes`. So does a show with a number (`1x02`, `s1e2`, `episode 2`).
- [x] Tapping one plays it, with next and previous in its show.

## When a video can't play

- [x] Delete a file in the Files app, come back without refreshing and tap it: `Can't play this video`, `The file was moved or deleted.` and `Try again`, plus `Play next` in a show.
- [x] Put the file back and tap `Try again`: it plays. A video that never played is not in History.

## Small fixes

- [ ] Unplug headphones, or turn Bluetooth off, while playing: it pauses.
- [x] The speed button goes 1 → 1.25 → 1.5 → 1.75 → 2 → 0.5.
- [x] A Moment's picture is the frame that was on screen when you tapped.
- [x] Open a half-watched video and leave at once: its position is kept.
- [x] In a show with two audio languages, pick the second one. The next episode also plays in it, in picture-in-picture too.

## Nothing else broke

- [x] Double-tap, long-press 2×, drag to scrub, pinch zoom, lock, rotate.
- [x] Next and previous several times quickly with the app open.
- [x] Background play with the screen off, and the notification's controls.
