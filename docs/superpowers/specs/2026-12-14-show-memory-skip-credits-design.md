# Show memory + skip credits — design

Date: 2026-12-14 · Status: awaiting approval · Order: 1 of 4 (migration v14)

## Intent

Binge-watching a show means repeating the same small adjustments every episode:
set the speed, switch the audio language, turn subtitles off, skip the intro, and
sit through (or manually skip) the credits. The app should learn these once per
show and apply them to every episode, including episodes added later.

## Goals

- Settings changed while watching an episode carry to every other episode of the
  same show, across app restarts.
- Skip-intro length can differ per show.
- A per-show "credits start" mark makes the next-episode countdown appear at the
  credits instead of at the end of the file.
- The user can see and clear what a show remembers.

## Non-goals

- Automatic intro/credits detection (audio fingerprinting).
- Per-show subtitle delay (delay is a property of one subtitle file).
- Per-season settings. One set per show.
- Cleaning up rows for shows whose files are gone (harmless; they come back if the
  show does).

## Anti-goals

- A setting applied "by the show" must never overwrite a choice the user made on
  that specific episode.
- Programmatic restores must never be recorded as if the user chose them.
- Videos that are not part of a show (movies, clips, externally opened files)
  behave exactly as today.

## How it works today

- Skip intro: one global length (`player.skipIntroSec`, default 85s). A "Skip
  Intro" pill shows in the first 5 minutes of videos 10+ minutes long and seeks
  forward by that length from the current position
  (`src/player/player-prefs.ts`, `handleSkipIntro` in `src/app/player.tsx`).
- Speed: `rate` is React state in the player screen. It survives next/prev in one
  session when "Remember speed" is on, and resets to 1× on a fresh open.
- Embedded subtitles: choice saved per video (`watch_progress.embedded_subtitle_id`,
  `'__off__'` sentinel); with nothing saved, the first track is auto-selected.
- External subtitles: per-video `subtitle_uri` + delay; sibling auto-detect
  otherwise (`src/subtitles/use-subtitles.ts`).
- Audio track: nothing is saved.
- Picture mode: saved per video (`watch_progress.display_mode`).
- Autoplay-next: a 5s countdown card on `playToEnd`, suppressed when backgrounded,
  when an A–B loop is active, or when an end-of-video sleep timer is armed.

## Approaches

1. **A `show_prefs` table keyed by the show's name-group key (chosen).** One row
   per show, typed columns, resolved at player open. New episodes inherit
   automatically because nothing is stored per episode.
2. **JSON blobs in the existing `settings` key-value table.** No migration, but
   untyped, unqueryable and awkward to test. Rejected.
3. **Stamp the values onto every episode's `watch_progress` row.** Reuses existing
   columns, but an episode added next week has no row, which defeats the purpose.
   Rejected.

## Design

### What counts as a show

`showKey` is the `key` of the **name-mode** group (`groupByName`) that contains the
video, and only when that group has two or more items. It is resolved from library
data, so it is the same whether the player was opened from the Videos tab, the
Folders tab, a playlist, an ad-hoc queue, or History. Externally opened videos that
are not in the library have no show. "Move to group" changes the key, and the
settings follow the group the video is now in.

Pure helper: `resolveShowKey(videoId, nameGroups): string | null`.

### Storage — migration v14

```sql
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
```

No foreign key on `show_prefs` (a show is not a row anywhere). New `src/db/show-prefs-repo.ts`
with `getShowPrefs`, `patchShowPrefs` (upsert of the given fields only),
`clearShowPref(field)`, `clearShowPrefs`.

### What is remembered, and which value wins

| Setting | Saved to the show when | Applied on open, in priority order |
|---|---|---|
| Speed | user changes speed (never the long-press boost) | show → current session rate (today's behaviour). Only when "Remember speed" is on. |
| Audio language | user picks an audio track | show language, if a track with that language exists → player default |
| Subtitles (embedded) | user picks a track or turns subtitles off | this video's saved choice → show (`'__off__'` or first track in that language; no match falls through) → first track (today's behaviour) |
| Subtitles (external) | user turns subtitles off (`'__off__'`); picking a file clears a stored `'__off__'` | this video's saved file → if show is `'__off__'`, no sibling auto-load → sibling auto-detect (today's behaviour) |
| Picture mode | user cycles to a named mode (Fit/Crop/Stretch/100%); free pinch zoom is not saved to the show | this video's saved mode → show → Fit |
| Intro length | set in the show sheet | show → global setting |
| Credits start | set in the show sheet or via the nudge | show only |

A pure `resolveEffectivePrefs(global, show, video)` returns the applied values and
is unit-tested.

**Only real user choices are recorded.** Today's guard does not achieve this:
`subtitleRestoredRef` is set synchronously after the automatic first-track pick
(`src/app/player.tsx:931`), so the following `subtitleTrackChange` event saves
that pick as if chosen, and `applyLoad` in `src/subtitles/use-subtitles.ts` nulls
the embedded track on every external load, which saves `'__off__'`. So existing
`embedded_subtitle_id` rows cannot be trusted as choices. Therefore:

- Show-pref writes and "user chose this" writes happen in the UI handlers (tracks
  sheet selection, speed button, picture-mode button), never in player event
  listeners.
- `watch_progress.subtitle_user_set` is set to 1 only from those handlers. A
  video's saved subtitle choice outranks the show **only when the flag is 1**.
  Existing rows default to 0, so they keep working as a fallback but lose to a
  show preference.

**Matching a remembered track.** Rips often have untagged tracks or several
tracks in one language (commentary, forced). The show stores the chosen track's
language, name and position. On open, pick the first available track matching, in
order: language and name; language only; name only (when no language was
stored); position (only when neither language nor name was stored). No match
falls through to the next priority level.

**Speed outside the show.** When a show's speed is applied, the session rate from
before is kept aside and restored when playback moves to an item with no show
(playlist or queue), so non-show videos are unaffected.

When show values are applied and differ from the defaults, one toast per player
open says so, e.g. `Boston Legal · 1.25× · English audio · subtitles off`. It does
not repeat on each autoplayed episode and must not overlap the resume snackbar.

### Skip credits

- With `credits_sec` set, when `position >= duration - credits_sec` the existing
  autoplay-next card appears with its 5s countdown **while playback continues**.
- At zero (or "Play now"): advance to the next episode and write the current one
  exactly as "Mark as played" does (completed, percent 1, position 0), so it never
  resumes inside the credits and Up next treats it as watched.
- Cancel: dismissed for the rest of this play of the episode, even if the user
  seeks back and crosses the mark again. The normal end-of-file card still
  appears at the real end.
- Without a Cancel, seeking back before the mark hides the card and crossing the
  mark again shows it again.
- Suppressed, exactly like today's card, when: there is no next item, autoplay is
  off, the app is backgrounded, an A–B loop is active, or an end-of-video sleep
  timer is armed. Also suppressed when the episode is opened or resumed already
  past the mark.
- Ignored as invalid when `credits_sec` is more than half the video's duration.
- Pure `shouldShowCreditsCard(...)`, unit-tested, sits beside `shouldAutoplayNext`.

### The show sheet ("This show")

A bottom sheet in the existing sheet style, titled with the show name.

- **Intro skip:** chips `Default (85s)` · `Off` · `60` · `85` · `90` · `120`
  (reuses `SKIP_INTRO_OPTIONS`).
- **Credits:** `Credits start here` captures `round(duration - position)`; enabled
  only in the last quarter of the video. When set, reads `Next episode starts
  1:32 before the end` with `Clear`.
- **Remembered:** one row each for speed, audio, subtitles, picture, each with a
  clear button; rows with nothing stored are hidden. `Reset all` at the bottom.

Entry points: a new chrome button in the player's bottom bar, shown only when the
video has a show; and an item in the group detail screen's overflow menu (the
credits capture row is hidden there).

### Credits nudge

When the user taps Next in the last 10% of an episode and the show has no credits
mark, a snackbar offers `Always go to the next episode from here?` with `Set`.
`Set` stores the mark from the position at the tap. Each time it is shown without
`Set`, `credits_nudges` increments; at 2 it stops appearing for that show.

## Testing

- Unit: `resolveShowKey`, `resolveEffectivePrefs`, `shouldShowCreditsCard`, credits
  capture validation, repo upsert/clear, migration v14.
- Device: audio and subtitle track selection by language across two episodes;
  credits card with playback continuing; gesture regression sweep with the new
  bottom-bar button.

## Left to the builder

- Exact icon and position of the bottom-bar button.
- How the player screen is split so `player.tsx` (1,788 lines) does not absorb all
  of this; a `use-show-prefs` hook is the expected shape.
- Toast and snackbar wording polish.

## Calls made without asking (please check)

- Implicit memory: changing a setting while watching saves it for the show; there
  is no "save for show" confirmation.
- Show speed obeys the existing "Remember speed" toggle.
- No per-show subtitle delay.
- Previously saved per-episode subtitle choices lose to a show preference,
  because the app cannot tell which of them a person actually made.
- Skipping at the credits records the episode the same way "Mark as played" does.
- The nudge stops after two ignores.
