# Smart resume rewind + "What did they say?" — short design

Date: 2026-12-14 · Status: awaiting approval · Order: 3 of 4 (no migration)

Two small player changes. Both are JS-only.

## A. Smart resume rewind

**Why:** resuming at the exact stop point drops you mid-sentence, and the longer
you were away the less you remember.

**Today:** the player seeks to the saved position when `shouldResume` is true
(over 5s in, not completed) and shows the resume snackbar.

**Change:** on auto-resume, seek to `saved - rewind`, where rewind depends on how
long ago the video was last played (`now - lastPlayedAt`):

| Away for | Rewind |
|---|---|
| under 2 minutes | 0 |
| under 1 hour | 3s |
| under 1 day | 10s |
| under 7 days | 20s |
| 7 days or more | 30s |

- Pure `resumeRewindMs(awayMs)` plus `resumeTargetMs(savedMs, awayMs)` (clamped
  at 0) in `src/player/resume.ts`, unit-tested.
- Applies only to the automatic resume. Not to `startMs` ("Play from here" on a
  moment), not to "Start over", not to autoplay into the next episode's saved
  position when that episode was never started.
- The stored position is not rewritten at read time. The under-2-minutes tier is
  what stops repeated open/close from walking the position backwards.
- The resume snackbar shows the position actually seeked to.
- Settings → Player: `Rewind a little when resuming`, on by default.

## B. "What did they say?"

**Why:** a missed line normally costs a double-tap back, opening the tracks
sheet, turning subtitles on, then turning them off again.

**Change:** one button in the player's bottom bar, next to the tracks button.
Pressing it seeks back 10 seconds and:

- **Subtitles already showing:** nothing else.
- **Subtitles off, a subtitle source exists:** subtitles turn on until playback
  passes the position where the button was pressed, plus 1 second, then turn off
  again. Source, in order: the external subtitle saved for this video; the show's
  subtitle language if show memory has one that is not off; an embedded track in
  the device language; the first embedded track; a sibling file found by
  auto-detect.
- **No subtitle source:** just the rewind, with a one-time toast `No subtitles
  for this video`.

Rules:

- The temporary switch is never saved: not to the video's subtitle choice and not
  to show memory. It uses the same "not user-driven" guard as subtitle restore.
- Pressing again while it is active rewinds a further 10 seconds; the turn-off
  point stays where it was first set.
- It ends early, leaving subtitles as the user set them, if the user picks a
  subtitle track or turns subtitles on or off by hand. It ends early and turns
  subtitles off if the user seeks or the video changes.
- A toast confirms: `Subtitles on for this line`.
- State machine in a pure module `src/player/replay-line.ts` (`idle` /
  `active{untilSec, restore}`), unit-tested.

## Approaches considered

- For B, snapping the rewind to the start of the previous subtitle cue instead of
  a flat 10s: nicer when cues are known, but only the external-subtitle path
  exposes cue lists. A flat 10s works for every source. Chosen: flat 10s.
- For A, a single fixed rewind (e.g. always 5s): simpler, but wrong at both ends.
  Chosen: tiers.

## Testing

Unit tests for both pure modules. Device: resume after each tier boundary;
button with embedded, external, and no subtitles; gesture regression sweep with
the added button.

## Calls made without asking (please check)

- The tier values and the flat 10 seconds.
- A bottom-bar button rather than a gesture.
