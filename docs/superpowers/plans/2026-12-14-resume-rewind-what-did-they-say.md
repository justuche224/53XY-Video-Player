# Smart Resume Rewind + "What did they say?" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resume a little before where the viewer stopped, scaled by how long they were away, and add one player button that rewinds 10 seconds with subtitles on just for that line.

**Architecture:** Two pure modules hold every rule (`src/player/resume.ts` gains the rewind tiers; new `src/player/replay-line.ts` holds the button's state machine and subtitle-source choice). `src/app/player.tsx` only wires them: the resume effect calls the new target function, and a small set of handlers drives the state machine from the existing time, seek and subtitle events. The subtitles hook gains a non-persisting way to show and hide a sidecar file.

**Tech Stack:** Expo SDK 56, React Native 0.85, expo-video (patched), expo-sqlite settings store, Jest (`jest-expo`), TypeScript. No native or `patches/` change. No migration.

**Spec:** `docs/superpowers/specs/2026-12-14-resume-rewind-what-did-they-say-design.md`

## Global Constraints

- Read the exact versioned docs at https://docs.expo.dev/versions/v56.0.0/ before writing any code (project rule in `AGENTS.md`).
- JS-only: no native module or `patches/` changes, no database migration.
- Rewind tiers, exact: away under 2 minutes → 0; under 1 hour → 3s; under 1 day → 10s; under 7 days → 20s; 7 days or more → 30s. The target is clamped at 0.
- The rewind applies only to the automatic resume. Not to `startMs`, not to Restart, not to a video with no saved position.
- The stored position is never rewritten at read time.
- The resume snackbar shows the position actually seeked to.
- Setting, exact copy: `Rewind a little when resuming`, in Settings → Player, on by default.
- The button rewinds exactly 10 seconds; subtitles turned on by it go off again when playback passes the press position plus 1 second.
- The temporary subtitle switch is never saved: not to the video's subtitle choice (`setEmbeddedSubtitleId`, `setSubtitlePrefs`) and not to show memory (`patchShow`).
- Toasts, exact copy: `Subtitles on for this line`; `No subtitles for this video` (at most once per opened video).
- Player writes from callbacks go through `ignoreIfReleased`. Chrome buttons use `ChromeButton` / `PlayerPressableScale`, never `Pressable`. Player chrome is fixed white (`ON_ARTWORK`).
- Tests: `npx jest --watchman=false --testPathIgnorePatterns "/node_modules/|/\.claude/"` and `npx tsc --noEmit` must be clean.

## Plan decisions the spec left open

- **Button position.** The spec says "bottom bar, next to the tracks button", but the tracks button is in the top bar. The button goes in the bottom bar, immediately left of the A-B button.
- **Subtitle source order.** The spec lists "the external subtitle saved for this video" first. When subtitles are off there is no saved external file (turning them off stores null), so that source cannot occur. The order used is: embedded track matching show memory (when it is a track, not `'off'`); embedded track in the device language; first embedded track; the sidecar file auto-detect would pick.
- **Unknown time away.** A missing, zero, negative or non-finite `awayMs` rewinds 0.

## Review Focus

1. Opening and closing a video repeatedly within 2 minutes must never walk the saved position backwards (rewind 0 in the first tier; stored position untouched).
2. A saved position smaller than the rewind (e.g. 8s saved, 30s rewind) resumes at 0, never negative, and the snackbar shows `0:00`.
3. The button's own 10-second seek must not be treated as a user seek that ends the temporary subtitles.
4. After the temporary subtitles end by any route (time passed, user seek, video change), no subtitle choice has been written anywhere, and the subtitle state equals what it was before the press.
5. Pressing the button when the user already has subtitles on, then reaching the turn-off point, must not turn the user's subtitles off.

---

### Task 1: Resume rewind (pure rules, setting, wiring)

**Files:**
- Modify: `src/player/resume.ts`, `src/player/__tests__/resume.test.ts`
- Modify: `src/player/use-player-prefs.ts` (and its parsers/defaults file if separate), `src/player/__tests__/player-prefs.test.ts`
- Modify: `src/app/settings/player.tsx`
- Modify: `src/app/player.tsx` (the resume effect near the `shouldResume` call)

**Interfaces:**
- Consumes: `ProgressEntry.lastPlayedAt` from `getProgressForVideo` (already present).
- Produces:
  ```ts
  // src/player/resume.ts
  export function resumeRewindMs(awayMs: number): number;
  export function resumeTargetMs(savedMs: number, awayMs: number, enabled: boolean): number;
  // usePlayerPrefs() result gains: resumeRewind: boolean (default true), setResumeRewind(v: boolean)
  ```

- [ ] **Step 1: Write failing tests** in `resume.test.ts`:

```ts
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
it.each([
  [0, 0], [2 * MIN - 1, 0], [2 * MIN, 3000], [HOUR - 1, 3000], [HOUR, 10_000],
  [DAY - 1, 10_000], [DAY, 20_000], [7 * DAY - 1, 20_000], [7 * DAY, 30_000], [400 * DAY, 30_000],
])('resumeRewindMs(%i) = %i', (away, want) => expect(resumeRewindMs(away)).toBe(want));
it.each([-1, NaN, Infinity])('unknown time away (%p) rewinds 0', (a) => expect(resumeRewindMs(a)).toBe(0));
it('subtracts the rewind', () => expect(resumeTargetMs(600_000, HOUR, true)).toBe(590_000));
it('clamps at 0', () => expect(resumeTargetMs(8_000, 7 * DAY, true)).toBe(0));
it('disabled returns the saved position', () => expect(resumeTargetMs(600_000, 7 * DAY, false)).toBe(600_000));
it('within 2 minutes returns the saved position', () => expect(resumeTargetMs(600_000, 30_000, true)).toBe(600_000));
```

- [ ] **Step 2:** Run `npx jest --watchman=false src/player/__tests__/resume.test.ts`; expect FAIL (functions not exported).
- [ ] **Step 3:** Implement both functions in `src/player/resume.ts`.
- [ ] **Step 4:** Add the `resumeRewind` boolean pref (setting key `player.resumeRewind`, default `true`, parsed the same way as `rememberSpeed`), with a test in `player-prefs.test.ts` that an unset value parses to `true` and `'false'`/`'0'` (whatever `rememberSpeed` uses) parses to `false`.
- [ ] **Step 5:** Add `<SettingSwitch label="Rewind a little when resuming" …>` in `src/app/settings/player.tsx`, directly under `Keep speed across episodes`.
- [ ] **Step 6:** In the resume effect of `src/app/player.tsx`, compute `const targetMs = resumeTargetMs(saved.positionMs, Date.now() - saved.lastPlayedAt, resumeRewind)` and use `targetMs / 1000` for `player.currentTime`, `openingSeekSecRef`, `lastPositionSecRef` and `setResumePositionSec`. Read the stored setting alongside the progress lookup (`readResumeRewind(db)`), because the prefs hook is still at its defaults when a video opens cold. Leave the `startMs` branch and the Restart handler untouched. `shouldResume` still decides on the saved position, not the target.
- [ ] **Step 7:** Run the two test files, the full suite and `npx tsc --noEmit`; expect PASS.
- [ ] **Step 8:** Commit: `feat(player): rewind a little when resuming, scaled by time away`

### Task 2: Replay-line rules (pure module)

**Files:**
- Create: `src/player/replay-line.ts`, `src/player/__tests__/replay-line.test.ts`

**Interfaces:**
- Consumes: `TrackMemory` from `@/db/show-prefs-repo`, `matchTrack` from `@/player/show-prefs`.
- Produces:
  ```ts
  export const REPLAY_BACK_SEC = 10;
  export const REPLAY_TAIL_SEC = 1;
  export type ReplaySource =
    | { kind: 'embedded'; trackId: string }
    | { kind: 'external'; uri: string };
  export type ReplayState =
    | { kind: 'idle' }
    | { kind: 'active'; untilSec: number; source: ReplaySource };
  export const REPLAY_IDLE: ReplayState;

  export interface ReplayTrack { id: string; language: string | null; name: string | null }
  export function pickReplaySource(input: {
    tracks: ReplayTrack[];
    showSubtitle: TrackMemory | 'off' | null;
    deviceLanguage: string;
    sidecarUri: string | null;
  }): ReplaySource | null;

  export interface ReplayPress {
    state: ReplayState;
    seekToSec: number;               // max(0, position - 10)
    enable: ReplaySource | null;     // turn this on now (null = nothing to turn on)
    toast: 'on' | 'none-available' | null;
  }
  export function pressReplay(state: ReplayState, input: {
    positionSec: number; subtitlesShowing: boolean; source: ReplaySource | null;
  }): ReplayPress;

  /** Time passed: returns the source to turn off when position >= untilSec. */
  export function tickReplay(state: ReplayState, positionSec: number):
    { state: ReplayState; disable: ReplaySource | null };

  /** 'user-subtitle' leaves subtitles as the user set them; the others turn the source off. */
  export function endReplay(state: ReplayState, reason: 'user-subtitle' | 'seek' | 'video-change'):
    { state: ReplayState; disable: ReplaySource | null };
  ```

- [ ] **Step 1: Write failing tests** covering, by name:
  - `pickReplaySource`: show-memory track wins; `'off'` in show memory is skipped; device-language track next (match on the language's first two letters, case-insensitive); first embedded track next; sidecar last; nothing → `null`.
  - `pressReplay` idle, subtitles showing: `seekToSec` is position − 10, state stays idle, `enable` null, `toast` null.
  - `pressReplay` idle, subtitles off, source given: state `active` with `untilSec = positionSec + 1`, `enable` = source, `toast: 'on'`.
  - `pressReplay` idle, subtitles off, no source: state idle, `toast: 'none-available'`.
  - `pressReplay` at position 4: `seekToSec` is 0.
  - `pressReplay` while active (position has moved back): `seekToSec` is position − 10, `untilSec` unchanged, `enable` null, `toast` null.
  - `tickReplay`: below `untilSec` → unchanged, `disable` null; at or above → idle, `disable` = source; idle → unchanged.
  - `endReplay`: `'user-subtitle'` → idle, `disable` null; `'seek'` and `'video-change'` → idle, `disable` = source; idle → unchanged, `disable` null.
- [ ] **Step 2:** Run the test file; expect FAIL (module missing).
- [ ] **Step 3:** Implement the module. No React, no imports beyond the two named above.
- [ ] **Step 4:** Run the test file, the full suite and `npx tsc --noEmit`; expect PASS.
- [ ] **Step 5:** Commit: `feat(player): pure rules for the replay-line button`

### Task 3: Player wiring and the button

**Files:**
- Modify: `src/subtitles/use-subtitles.ts`
- Modify: `src/components/player/bottom-bar.tsx`
- Modify: `src/app/player.tsx`
- Test: `src/components/__tests__/replay-line-button.test.tsx` (new)

**Interfaces:**
- Consumes: everything Task 2 produces; `subtitles.candidates`, `subtitles.active` and `pickAutoLoad` from the subtitles code; `subtitleTracks`, `activeSubtitle`, `showPrefs.prefs.subtitle`, `handleSeek`, `showToast` in `player.tsx`.
- Produces:
  ```ts
  // UseSubtitles gains (neither writes to the database or to show memory):
  showTemporary: (uri: string) => Promise<void>;  // load and display this sidecar file
  clearTemporary: () => void;                      // hide it again
  // BottomBarProps gains:
  onReplayLine?: () => void;
  replayLineActive?: boolean;
  ```

- [ ] **Step 1: Write the failing component test:** rendering `BottomBar` with `onReplayLine` shows a button with `accessibilityLabel="What did they say?"`; pressing it calls the handler once; without the prop the button is absent. Follow the mocking pattern of `src/components/__tests__/up-next-shelf.test.tsx`.
- [ ] **Step 2:** Run it; expect FAIL.
- [ ] **Step 3:** Add the button to `BottomBar`, immediately left of the A-B button, as a `ChromeButton` with the MaterialIcons glyph `hearing` (tinted with the theme's primary colour while `replayLineActive`).
- [ ] **Step 4:** Add `showTemporary` / `clearTemporary` to `useSubtitles`, reusing `applyLoad` with `persist: false`. `clearTemporary` must not call `setSubtitlePrefs`. They must not flip any "user chose" flag the hook keeps.
- [ ] **Step 5:** Wire `player.tsx`:
  - Hold `ReplayState` in a ref plus a boolean state for the button tint.
  - `handleReplayLine`: compute `subtitlesShowing` (`activeSubtitle !== null || subtitles.active !== null`) and `source` (`pickReplaySource` with the sidecar uri from `pickAutoLoad(subtitles.candidates, deviceLanguage)`); call `pressReplay`; mark the next seek as the button's own; `handleSeek(seekToSec)`; apply `enable` (embedded: `player.subtitleTrack = track` inside `ignoreIfReleased`, without calling `onUserSelectSubtitle`; external: `subtitles.showTemporary(uri)`); show the toast (`none-available` at most once per `videoId`).
  - In the existing time-update path call `tickReplay` and apply `disable` (embedded: `player.subtitleTrack = null`; external: `subtitles.clearTemporary()`).
  - Call `endReplay('seek')` from every user seek path (seek bar, double-tap, moment jump, intro skip, Restart) but not from the button's own seek; `endReplay('video-change')` when `videoId` changes or on unmount; `endReplay('user-subtitle')` from `onUserSelectSubtitle` and from the external subtitle select, clear and pick handlers.
  - Do not offer the button (`onReplayLine` undefined) while the screen is locked.
- [ ] **Step 6:** Run the component test, the full suite and `npx tsc --noEmit`; expect PASS.
- [ ] **Step 7:** Commit: `feat(player): "what did they say?" button`

### Task 4: Docs and device checklist

**Files:**
- Modify: `docs/HANDOFF.md` (status row, feature bullet, test count; follow the file's own update rule)
- Create: `docs/superpowers/plans/2026-12-14-resume-rewind-device-checklist.md`

- [ ] **Step 1:** Add the HANDOFF row `Smart resume rewind + "What did they say?"` with status `built (device-verify pending)` and a bullet stating the tiers, the setting name, the button's position and the never-saved rule.
- [ ] **Step 2:** Create the checklist with these unchecked items:
  - Close and reopen within 2 minutes, five times: the position does not move back.
  - Reopen after 5 minutes: resumes 3 seconds earlier; the snackbar shows the earlier time.
  - A video last played over a week ago resumes 30 seconds earlier.
  - A video stopped at 0:08 and reopened a day later starts at 0:00.
  - Setting off: resumes at the exact saved position.
  - Restart and a moment's "Play from here" are not rewound.
  - Button with an embedded-subtitle episode, subtitles off: rewinds 10 seconds, subtitles appear, then go off just after the original point; reopening the tracks sheet still shows Off; the next episode opens with subtitles off.
  - Button with a sidecar `.srt` and subtitles off: same behaviour.
  - Button with subtitles already on: rewinds only; subtitles stay on afterwards.
  - Button with no subtitles at all: rewinds, toast once.
  - Press twice quickly: rewinds 20 seconds in total; subtitles still go off at the first point.
  - While active: drag the seek bar (subtitles go off); pick a subtitle track by hand (your choice stays).
  - While active: skip to the next episode (no subtitles carried over).
  - Bottom bar fits in portrait on a narrow phone with A-B, picture mode and speed.
  - Gesture regression sweep (double-tap, long-press boost, pinch, drag-scrub) with the new button present.
- [ ] **Step 3:** Commit: `docs: record resume rewind and the replay-line button`
