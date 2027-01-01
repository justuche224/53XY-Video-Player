# Skip intro: marked intros and custom lengths — design

Date: 2027-01-01 · Status: approved · Migration v16

## Intent

Many shows open with a cold open: the episode plays for a while, then the theme
song starts. Skip Intro can't handle that. It is offered for the first five
minutes whatever is on screen, and jumps forward from wherever you are. If you tap
it too early you skip story, and if the theme starts after 5:00 the button never
shows. The skip lengths are also limited to 60, 85, 90 or 120 seconds.

The goal is for a show to know where its theme song is, so the button shows
exactly while the intro plays and lands exactly where the episode resumes. Any
length can be used, not just the presets.

## Goals

- A show can store where its intro starts and ends. The mark is set while
  watching, or typed in.
- For a show with a marked intro, Skip Intro shows only during the intro, even
  when the controls are hidden, and jumps to the intro's end.
- Any intro length can be set, in Settings → Player and in a show's sheet.

## Non-goals

- Automatic intro detection by recognizing the theme song's audio across
  episodes. This is the only real fix for shows whose cold open changes length
  from episode to episode. It is a large native project and is not part of this
  change.
- Per-episode intro marks. One mark per show.
- Auto-skipping without a tap.

## Anti-goals

- Videos that aren't part of a show, and shows with no intro mark, must behave
  exactly as today, except that the length can now be any value.
- The button must never cover the controls or the subtitles in a way that makes
  either unusable.

## How it works today

- The global length is `player.skipIntroSec`, restricted to `SKIP_INTRO_OPTIONS`
  `[0, 60, 85, 90, 120]` with a default of 85. `parseSkipIntroSec` falls back to 85
  for any other stored value (`src/player/player-prefs.ts`).
- The per-show length is `show_prefs.intro_sec`: NULL means use the global value,
  0 means off for this show (`src/db/show-prefs-repo.ts`). The show sheet offers
  the same preset chips (`src/components/player/show-sheet.tsx`).
- The pill shows when `shouldShowSkipIntro` is true: length > 0, not dismissed,
  video 10+ minutes long, position under 5:00. It renders inside
  `ControlsOverlay`, so it is seen only while the controls are on screen.
  Tapping it seeks to `position + length` and dismisses it for the episode
  (`handleSkipIntro` in `src/app/player.tsx`).

## Approaches

1. **A stored intro start per show, with the length as today (chosen).** The
   intro is `[start, start + length]`. The button shows at the right time and
   jumps to an exact point. This works when the theme starts at the same time in
   every episode. The owner chose this approach, with today's behavior as the
   fallback.
2. **Keep the relative jump but let a show widen the window.** Cheap, and it
   copes with varying cold opens. But the user still has to catch the theme and
   tap at the right moment, which is today's problem.
3. **Automatic detection by audio fingerprinting.** Copes with everything, but
   it is a big native project (audio decode plus fingerprint matching). Deferred;
   see Non-goals.

## Design

### Model

- The intro **length** stays `intro_sec` per show, with the global
  `player.skipIntroSec` as the fallback. It can now be any whole number of
  seconds from 1 to 600; 0 still means off.
- New **start** per show: `show_prefs.intro_start_sec INTEGER`, where NULL means
  no mark. Migration **v16**:
  `ALTER TABLE show_prefs ADD COLUMN intro_start_sec INTEGER;`
- `ShowPrefs.introStartSec: number | null` is added to the repo (read, patch,
  `EMPTY_SHOW_PREFS`). "Reset all" clears it too, because it deletes the row.
- Start and length are independent fields. The intro is the start plus the
  resolved length. "Intro ends here" and the times dialog both work by setting
  the length.

### When the button shows and where it jumps

A pure `skipIntroAction(positionSec, durationSec, startSec, lengthSec, dismissed)`
returns `null` (hide) or `{ targetSec }`:

- **Marked** (`startSec !== null`, length > 0, `start + length <= duration`):
  show while `start <= position < start + length` and not dismissed. The target
  is `start + length`. The 10-minute and 5-minute rules don't apply.
- **Unmarked**, or a mark that doesn't fit this episode (`start + length >
  duration`): today's rules and today's relative target (`position + length`,
  clamped to the duration).
- Length 0 means it never shows.

It replaces `shouldShowSkipIntro`. The render and `handleSkipIntro` both call it.

Tapping dismisses the button for the episode, as today. If the user doesn't tap,
the button goes away at the end of the intro, and seeking back into the intro
brings it back.

### Showing without the controls

For a **marked** intro, the pill renders outside `ControlsOverlay`, above the
gesture layer. It sits bottom-right: above the bottom bar when the controls are
visible, lower when they are hidden (the same idea as `SubtitleOverlay`'s
`lifted`). It is hidden while the screen is locked and in picture-in-picture.
An **unmarked** intro keeps today's placement inside the controls.

### Show sheet

The intro section has three parts:

- **Length chips:** `Default (85s)` · `Off` · `60` · `85` · `90` · `120` ·
  `Custom…`. After a custom length is set, the chip reads the value as m:ss (for
  example `1:47`) and is selected. Tapping it opens the length dialog again.
- **Marking (player only, the same `capture` prop as credits):**
  - `Intro starts here` sets `introStartSec = round(position)`. It is enabled in
    the first half of the video.
  - `Intro ends here` sets `introSec = round(position - start)`. It is enabled
    when a start exists and `0 < position - start <= 600`.
- **The mark row** shows when a start exists: `Intro 2:10 – 3:35`, or
  `Intro at 2:10 · skip off` when the resolved length is 0. It has an `Edit`
  action and a `Clear` action. `Clear` sets `introStartSec: null` and leaves the
  length alone. When no start exists, the row is replaced by a `Set intro times`
  action, so the group screen (which has no `capture`) can still set a mark.

**Intro times dialog:** two fields, `Starts at` and `Ends at`, each entered as
minutes and seconds in two number boxes (Android's number keypad has no colon,
so a single `m:ss` box would mean switching keyboards). It is prefilled from the
current mark. Saving patches `{ introStartSec: start, introSec: end - start }`. Set is
disabled unless both parse, `end > start`, and `end - start <= 600`.

**Length dialog:** one field, `Intro length`, entered the same way, from 1 to 600
seconds.

Only one of the sheet and a dialog is open at a time. Opening a dialog hides the
sheet, and closing or saving the dialog brings the sheet back, so two Compose
windows are never stacked.

### Settings → Player

The `Skip intro` chips become `Off` · `+60s` · `+85s` · `+90s` · `+120s` ·
`Custom…`. A custom value shows on the last chip as, for example, `+1:47`, and the
chip is selected. The chip opens the same length dialog.

`parseSkipIntroSec` accepts any integer from 0 to 600. Anything else still falls
back to 85. `SkipIntroSec` becomes `number`.

### Shared pieces

- `clockPartsToSec(minutes, seconds)` and `secToClockParts(sec)` convert between
  the two boxes and whole seconds. They live in `src/player/format-time.ts` next to
  `formatTime`, which is reused for output.
- One dialog component, `ClockFieldsDialog`, takes a title, one or two labelled
  fields, a validator and a confirm callback, and backs both dialogs. It is built
  on `ExpressiveDialog` with the same actions style as `CustomLengthDialog`.

## Testing

- Unit: the clock-part conversions, `parseSkipIntroSec` (custom values, bounds),
  `skipIntroAction` (marked window edges, a mark that doesn't fit, the unmarked
  fallback, length 0, dismissed), repo read and patch of `intro_start_sec`,
  migration v16.
- Component: the show sheet (custom chip, capture enablement, mark row,
  Clear, the dialog flow) and the settings custom chip.
- Device: mark an intro on a cold-open show; the pill shows at the mark without
  touching the screen and lands on the end; the next episode reuses it; the group
  screen's Set intro times; lock and PiP hide the pill; gesture regression around
  the pill.

## Left to the builder

- Exact pixel offsets of the pill in its two positions.
- Whether `ClockFieldsDialog` replaces `CustomLengthDialog` (don't, unless it's
  trivially the same).

## Calls made without asking (please check)

- The longest allowed intro is 10 minutes (600 s), for both custom lengths and
  marks.
- `Intro starts here` is only enabled in the first half of the video.
- Clearing the mark keeps the show's length. To switch the intro off, use `Off`.
- A mark that runs past the end of a short episode is ignored for that episode,
  which falls back to today's behavior.
- An unmarked intro's pill still shows only with the controls, as today.
