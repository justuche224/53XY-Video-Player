# Show Memory + Skip Credits Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. The owner has chosen Codex subagents as the implementers.

**Goal:** Per-show memory of speed, audio track, subtitles, picture mode, intro length and a credits mark that brings the next-episode countdown forward.

**Architecture:** A `show_prefs` SQLite table keyed by the name-group key, read at player open. All decisions live in two pure modules (`src/player/show-prefs.ts`, `src/player/credits.ts`); the player screen only wires them. Writes happen in UI handlers, never in player event listeners.

**Tech Stack:** Expo SDK 56, React Native 0.85, expo-sqlite, expo-video 56.1.4 (patched), Jest (`jest-expo`), TypeScript.

**Spec:** `docs/superpowers/specs/2026-12-14-show-memory-skip-credits-design.md`

## Global Constraints

- Read https://docs.expo.dev/versions/v56.0.0/ before writing any Expo SDK code (`AGENTS.md`). Verify types against `node_modules/<pkg>/build/*.d.ts`.
- Work on branch `feat/show-memory`, created from `main`. Never commit to `main`.
- Migration number is **14**. `LATEST_VERSION` becomes 14.
- JS-only: no native module or `patches/` changes.
- Tests: `npx jest --testPathIgnorePatterns "/node_modules/|/\.claude/" <path>`. Types: `npx tsc --noEmit`. Both must be clean at the end of every task.
- Player chrome is fixed white, never theme `onSurface`. Chrome buttons use `ChromeButton` / `PlayerPressableScale` (raw `Gesture.Tap`), never RNGH `Pressable`.
- Every `player.*` write from a callback goes through `ignoreIfReleased`.
- Videos with no show (`showKey === null`) must behave exactly as before.
- Subtitle "off" sentinel is the existing `EMBEDDED_SUBTITLE_OFF` (`'__off__'`).
- Exact copy: sheet title is the show title; chips `Default (85s)` (number = current global value), `Off`, `60`, `85`, `90`, `120`; button `Credits start here`; status `Next episode starts M:SS before the end`; `Clear`; `Reset all`; nudge `Always go to the next episode from here?` with action `Set`.

## Review Focus

Each of these has a test in Task 2.

1. Episode tracks with no language tag and no name: the remembered track is matched by position.
2. An episode shorter than twice the credits length: no credits card.
3. An episode opened or resumed already past the credits mark: no credits card.
4. A movie, a single-item group, or an externally opened file: no show, nothing saved or applied.
5. The remembered language is missing from this episode: falls through to the next priority, not to "off".

---

### Task 1: Migration v14 and the show-prefs repo

**Files:**
- Modify: `src/db/schema.ts`, `src/db/progress-repo.ts`
- Create: `src/db/show-prefs-repo.ts`
- Test: `src/db/__tests__/schema.test.ts`, `src/db/__tests__/show-prefs-repo.test.ts`, `src/db/__tests__/progress-repo-subtitle.test.ts`

**Interfaces:**
- Produces:

```ts
// src/db/show-prefs-repo.ts
export interface TrackMemory { language: string | null; name: string | null; index: number | null }
export interface ShowPrefs {
  introSec: number | null;          // null = global, 0 = off
  creditsSec: number | null;        // seconds before the end
  rate: number | null;
  audio: TrackMemory | null;
  subtitle: TrackMemory | 'off' | null;
  displayMode: string | null;
  creditsNudges: number;
}
export const EMPTY_SHOW_PREFS: Readonly<ShowPrefs>;
export type ShowPrefsPatch = Partial<Omit<ShowPrefs, 'creditsNudges'>>;
export function getShowPrefs(db: SQLiteDatabase, showKey: string): Promise<ShowPrefs>;
export function patchShowPrefs(db: SQLiteDatabase, showKey: string, patch: ShowPrefsPatch, nowMs: number): Promise<void>;
export function incrementCreditsNudges(db: SQLiteDatabase, showKey: string, nowMs: number): Promise<void>;
export function clearShowPrefs(db: SQLiteDatabase, showKey: string): Promise<void>;

// src/db/progress-repo.ts
export function getEmbeddedSubtitleChoice(db: SQLiteDatabase, videoId: string): Promise<{ id: string | null; userSet: boolean }>;
export function setEmbeddedSubtitleId(db, videoId, trackId, nowMs, userSet?: boolean): Promise<void>; // userSet defaults to false
```

- [ ] **Step 1: Failing schema test.** In `schema.test.ts` add `migration 14 creates show_prefs and adds subtitle_user_set`: `LATEST_VERSION === 14`; the v14 `up` contains `CREATE TABLE IF NOT EXISTS show_prefs`, each column from the spec's SQL block (`intro_sec`, `credits_sec`, `rate`, `audio_language`, `audio_name`, `audio_index`, `subtitle_language`, `subtitle_name`, `subtitle_index`, `display_mode`, `credits_nudges INTEGER NOT NULL DEFAULT 0`, `updated_at INTEGER NOT NULL`), and `ALTER TABLE watch_progress ADD COLUMN subtitle_user_set INTEGER NOT NULL DEFAULT 0`.
- [ ] **Step 2:** Run the schema test; expect FAIL (`LATEST_VERSION` is 13).
- [ ] **Step 3:** Add migration 14 to `src/db/schema.ts` with the spec's SQL; bump `LATEST_VERSION`.
- [ ] **Step 4: Failing repo tests** in `show-prefs-repo.test.ts`, using the `makeFakeDb` pattern from `progress-repo-subtitle.test.ts`:
  - `getShowPrefs` with no row equals `EMPTY_SHOW_PREFS` (all null, `creditsNudges: 0`).
  - A row with `subtitle_language: '__off__'` maps to `subtitle: 'off'`.
  - A row with `audio_language: 'en', audio_name: 'Commentary', audio_index: 1` maps to `audio: { language: 'en', name: 'Commentary', index: 1 }`; all three null maps to `audio: null`.
  - `patchShowPrefs(db, 'boston legal', { rate: 1.25 }, 5)` issues one `INSERT INTO show_prefs ... ON CONFLICT(show_key) DO UPDATE` whose SET clause names `rate` and `updated_at` and no other pref column.
  - `patchShowPrefs(..., { subtitle: 'off' }, ...)` writes `'__off__'`, `null`, `null` to the three subtitle columns; `{ subtitle: null }` writes three nulls.
  - `incrementCreditsNudges` SQL contains `credits_nudges = credits_nudges + 1`.
  - `clearShowPrefs` issues `DELETE FROM show_prefs WHERE show_key = ?`.
- [ ] **Step 5:** Run; expect FAIL (module missing). Implement `show-prefs-repo.ts`. `patchShowPrefs` builds its column list from the keys present in the patch (a key present with `null` clears that field).
- [ ] **Step 6: Failing progress-repo tests:** `getEmbeddedSubtitleChoice` returns `{ id: 't2', userSet: true }` for a row `{ embedded_subtitle_id: 't2', subtitle_user_set: 1 }` and `{ id: null, userSet: false }` for no row; `setEmbeddedSubtitleId(db, 'v1', 't2', 9, true)` params end with `1`, and without the fifth argument end with `0`, and the UPDATE clause sets `subtitle_user_set = excluded.subtitle_user_set`.
- [ ] **Step 7:** Implement both in `progress-repo.ts`. Keep `getEmbeddedSubtitleId` exported and unchanged for existing callers.
- [ ] **Step 8:** Run all three test files and `npx tsc --noEmit`; expect PASS.
- [ ] **Step 9:** Commit: `feat(db): add show_prefs table and subtitle_user_set (migration v14)`.

---

### Task 2: Pure decision logic

**Files:**
- Create: `src/player/show-prefs.ts`, `src/player/credits.ts`
- Test: `src/player/__tests__/show-prefs.test.ts`, `src/player/__tests__/credits.test.ts`

**Interfaces:**
- Consumes: `ShowPrefs`, `TrackMemory`, `EMPTY_SHOW_PREFS` (Task 1); `Group` from `@/library/types`; `EMBEDDED_SUBTITLE_OFF`.
- Produces:

```ts
// src/player/show-prefs.ts
export interface TrackLike { id?: string; language?: string | null; name?: string | null }
export function resolveShowKey(videoId: string, nameGroups: Group[]): string | null;
export function toTrackMemory(track: TrackLike, index: number): TrackMemory; // '' and undefined become null
export function matchTrack<T extends TrackLike>(tracks: T[], memory: TrackMemory): T | null;
export function resolveIntroSec(globalSec: number, show: ShowPrefs): number;
export function resolveRate(show: ShowPrefs, sessionRate: number, rememberSpeed: boolean): number;
export function resolveDisplayMode(videoMode: string | null, show: ShowPrefs): string | null;
export type SubtitleDecision =
  | { kind: 'off' }
  | { kind: 'track'; id: string }
  | { kind: 'default' };                       // today's behaviour: first track
export function decideEmbeddedSubtitle<T extends TrackLike>(
  tracks: T[], videoChoice: { id: string | null; userSet: boolean }, show: ShowPrefs,
): SubtitleDecision;
export function appliedSummary(
  showTitle: string, applied: { rate: number | null; audioLabel: string | null; subtitle: 'off' | string | null },
): string | null;

// src/player/credits.ts
export const CREDITS_CAPTURE_MIN_FRACTION = 0.75;
export const CREDITS_NUDGE_MIN_FRACTION = 0.9;
export const CREDITS_NUDGE_LIMIT = 2;
export function captureCreditsSec(positionSec: number, durationSec: number): number | null;
export function creditsMarkSec(durationSec: number, creditsSec: number | null): number | null;
export interface CreditsCardInput {
  positionSec: number; durationSec: number; creditsSec: number | null;
  hasNext: boolean; autoplayEnabled: boolean; sleepAtEndArmed: boolean;
  appActive: boolean; abLoopActive: boolean; cancelled: boolean; openedPastMark: boolean;
}
export function shouldShowCreditsCard(input: CreditsCardInput): boolean;
export function shouldNudgeCredits(positionSec: number, durationSec: number, show: ShowPrefs): boolean;
```

- [ ] **Step 1: Failing tests, `show-prefs.test.ts`:**
  - `resolveShowKey`: returns the key of the group containing the id when `count >= 2`; `null` for a one-item group; `null` when no group contains it (external file).
  - `toTrackMemory({ language: '', name: undefined }, 2)` equals `{ language: null, name: null, index: 2 }`.
  - `matchTrack` order, with tracks `[en/"Main", en/"Commentary", ja/null]`: memory `{en, Commentary, 0}` returns the second; `{en, "Gone", 5}` returns the first (language only); `{null, "Commentary", 0}` returns the second (name only); `{null, null, 2}` returns the third (index); `{fr, null, 0}` returns `null`; `{null, null, 9}` returns `null`.
  - `resolveIntroSec(85, { ...EMPTY, introSec: null })` is 85; with `introSec: 0` is 0; with `introSec: 120` is 120.
  - `resolveRate`: show rate 1.25, session 1, remember on gives 1.25; remember off gives 1; show null, session 1.5, remember on gives 1.5.
  - `resolveDisplayMode('crop', show with 'stretch')` is `'crop'`; `(null, 'stretch')` is `'stretch'`; `(null, null)` is `null`.
  - `decideEmbeddedSubtitle`, tracks `[a:en, b:es]`:
    - video `{ id: 'b', userSet: true }`, show `'off'` gives `{ kind: 'track', id: 'b' }`.
    - video `{ id: '__off__', userSet: true }` gives `{ kind: 'off' }`.
    - video `{ id: 'b', userSet: false }`, show `'off'` gives `{ kind: 'off' }`.
    - video `{ id: 'b', userSet: false }`, show `{ language: 'en' }` gives track `a`.
    - video `{ id: 'b', userSet: false }`, show null gives track `b`.
    - video `{ id: null }`, show `{ language: 'fr' }` gives `{ kind: 'default' }` (Review Focus 5).
    - video `{ id: 'gone', userSet: true }` (id not in tracks), show null gives `{ kind: 'default' }`.
  - `appliedSummary('Boston Legal', { rate: 1.25, audioLabel: 'English', subtitle: 'off' })` is `'Boston Legal · 1.25× · English audio · subtitles off'`; a subtitle label `'Spanish'` renders `'Spanish subtitles'`; all null returns `null`; `rate: 1` is omitted.
- [ ] **Step 2: Failing tests, `credits.test.ts`:**
  - `captureCreditsSec(1200, 1290)` is 90; `(600, 1290)` is `null` (before 75%); `(1290, 1290)` is 1 (minimum); `(10, 0)` is `null`.
  - `creditsMarkSec(1290, 90)` is 1200; `(1290, null)` is `null`; `(1290, 0)` is `null`; `(170, 90)` is `null` (more than half; Review Focus 2).
  - `shouldShowCreditsCard` is true for `{ positionSec: 1200, durationSec: 1290, creditsSec: 90, hasNext: true, autoplayEnabled: true, sleepAtEndArmed: false, appActive: true, abLoopActive: false, cancelled: false, openedPastMark: false }`, and false when each of these is flipped one at a time: `positionSec: 1199`, `hasNext: false`, `autoplayEnabled: false`, `sleepAtEndArmed: true`, `appActive: false`, `abLoopActive: true`, `cancelled: true`, `openedPastMark: true` (Review Focus 3), `creditsSec: null`.
  - `shouldNudgeCredits(1170, 1290, EMPTY)` is true; `(1100, 1290, EMPTY)` false; with `creditsSec: 90` false; with `creditsNudges: 2` false.
- [ ] **Step 3:** Run both; expect FAIL (modules missing).
- [ ] **Step 4:** Implement both modules. `decideEmbeddedSubtitle` priority: user-set video choice that resolves, then show (`'off'` or `matchTrack`), then a non-user-set video choice that resolves, then `default`.
- [ ] **Step 5:** Run both and `npx tsc --noEmit`; expect PASS.
- [ ] **Step 6:** Commit: `feat(player): pure show-memory and credits decision logic`.

---

### Task 3: Wire show identity, speed, picture mode and intro into the player

**Files:**
- Create: `src/player/use-show-prefs.ts`
- Modify: `src/app/player.tsx`
- Test: `src/player/__tests__/use-show-prefs.test.tsx`

**Interfaces:**
- Consumes: Task 1 repo, Task 2 `resolveShowKey`, `resolveIntroSec`, `resolveRate`, `resolveDisplayMode`.
- Produces:

```ts
// src/player/use-show-prefs.ts
export function useShowPrefs(showKey: string | null): {
  prefs: ShowPrefs;             // EMPTY_SHOW_PREFS until loaded or when showKey is null
  loadedKey: string | null;     // the showKey `prefs` belongs to; null while loading
  patch: (p: ShowPrefsPatch) => void;   // optimistic; no-op when showKey is null
  clearAll: () => void;
  bumpNudge: () => void;
};
```

In `player.tsx`: `const nameGroups = useGroups('name').groups; const showKey = useMemo(() => isExternal ? null : resolveShowKey(videoId, nameGroups), ...)`; `showTitle` is that group's `title`.

- [ ] **Step 1: Failing hook test** (`@testing-library/react-native` `renderHook`, mock `expo-sqlite`'s `useSQLiteContext` and the repo module): with `showKey: null`, `patch({ rate: 2 })` calls no repo function; with `'a'`, `prefs` becomes the repo's value and `loadedKey` is `'a'`; `patch({ rate: 2 })` updates `prefs.rate` immediately and calls `patchShowPrefs` once; changing `showKey` to `'b'` sets `loadedKey` to `null` until the second read resolves, and a late result for `'a'` is discarded.
- [ ] **Step 2:** Run; expect FAIL. Implement the hook.
- [ ] **Step 3: Speed.** In `player.tsx`:
  - When `loadedKey === showKey` and it changes: if `showKey !== null`, stash the current `rate` in `preShowRateRef` (only if not already stashed), then apply `resolveRate(prefs, rate, rememberSpeed)` through `handleCycleRate`. If `showKey === null` and `preShowRateRef.current !== null`, restore it and clear the ref.
  - Split `handleCycleRate` so the bottom bar's `onCycleRate` calls a new `handleUserRate(newRate)` that applies the rate and calls `showPrefs.patch({ rate: newRate })` only when `rememberSpeed` is on. The long-press boost and `handleNavigateTo`'s reset keep calling the non-saving path.
- [ ] **Step 4: Picture mode.** Where the saved per-video display mode is restored, use `resolveDisplayMode(videoMode, prefs)`. In `handleCycleDisplayMode` and the pinch-snap branch that produces `kind: 'mode'`, also call `showPrefs.patch({ displayMode: mode })`. A free-zoom result patches nothing.
- [ ] **Step 5: Intro.** Replace the three uses of `skipIntroSec` in `shouldShowSkipIntro(...)` / `handleSkipIntro` with `resolveIntroSec(skipIntroSec, showPrefs.prefs)`.
- [ ] **Step 6:** Run the full suite and `npx tsc --noEmit`; expect PASS.
- [ ] **Step 7:** Commit: `feat(player): apply and save per-show speed, picture mode and intro length`.

---

### Task 4: Audio and subtitle tracks

**Files:**
- Modify: `src/app/player.tsx`, `src/components/player/tracks-sheet.tsx`, `src/subtitles/use-subtitles.ts`
- Test: `src/subtitles/__tests__/auto-load-policy.test.ts` (new pure helper below)

**Interfaces:**
- Consumes: `getEmbeddedSubtitleChoice`, `setEmbeddedSubtitleId(..., userSet)`, `getShowPrefs`, `decideEmbeddedSubtitle`, `matchTrack`, `toTrackMemory`, `appliedSummary`.
- Produces:
  - `TracksSheetProps` gains `onUserSelectSubtitle(track: SubtitleTrack | null, index: number): void`, `onUserSelectAudio(track: AudioTrack, index: number): void`, `onUserPickExternal(): void`. The sheet calls them from its existing select handlers, in addition to what it does today.
  - `useSubtitles` options gain `suppressAutoLoad?: boolean`.
  - `export function shouldAutoLoadSibling(embeddedActive: boolean, hasFolder: boolean, suppress: boolean): boolean` in `src/subtitles/use-subtitles.ts` (or a sibling file if exporting from the hook file is awkward).

- [ ] **Step 1: Failing test:** `shouldAutoLoadSibling(false, true, false)` true; false when `embeddedActive`, when `!hasFolder`, when `suppress`.
- [ ] **Step 2:** Implement it and use it at the "Do not auto-load over an embedded track" check in the video-change effect. The remembered per-video file branch above it is untouched. Pass `suppressAutoLoad: showPrefs.loadedKey === showKey && showPrefs.prefs.subtitle === 'off'` from the player; while show prefs for a non-null `showKey` are still loading, delay that effect's auto-detect branch rather than guessing.
- [ ] **Step 3: Stop saving automatic picks.** In the `subtitleTrackChange` listener, delete the `setEmbeddedSubtitleId` write. In its place, `onUserSelectSubtitle` in the player does: `setEmbeddedSubtitleId(db, videoId, track?.id ?? EMBEDDED_SUBTITLE_OFF, Date.now(), true)` (when `canPersist`) and `showPrefs.patch({ subtitle: track ? toTrackMemory(track, index) : 'off' })`. `onUserPickExternal` patches `{ subtitle: null }` only when the stored value is `'off'`.
- [ ] **Step 4: Restore by priority.** In the `availableSubtitleTracksChange` handler, replace the `getEmbeddedSubtitleId` call with `Promise.all([getEmbeddedSubtitleChoice(db, id), showKey ? getShowPrefs(db, showKey) : EMPTY_SHOW_PREFS])` and apply `decideEmbeddedSubtitle`: `off` sets `player.subtitleTrack = null`; `track` sets the track with that id; `default` sets `tracks[0]`. Keep the `cancelled` and `ignoreIfReleased` guards and the DB-error fallback. Read `showKey` through a ref so the listener does not rebind.
- [ ] **Step 5: Audio.** In `availableAudioTracksChange`, once per player (guard ref reset in the effect, like the subtitle one): if the show has `audio`, `matchTrack(tracks, prefs.audio)`; when it returns a track that is not already active, set `player.audioTrack` inside `ignoreIfReleased`. `onUserSelectAudio` patches `{ audio: toTrackMemory(track, index) }`.
- [ ] **Step 6: Applied toast.** After restore, compute `appliedSummary(showTitle, ...)` from what was actually applied from the show (not from per-video values) and `showToast` it at most once per player-screen mount (a ref, not reset in `handleNavigateTo`), delayed until the resume snackbar is not visible.
- [ ] **Step 7:** Run the full suite and `npx tsc --noEmit`; expect PASS.
- [ ] **Step 8:** Commit: `feat(player): remember audio and subtitle choices per show`.

---

### Task 5: Skip credits

**Files:**
- Modify: `src/app/player.tsx`

**Interfaces:**
- Consumes: `creditsMarkSec`, `shouldShowCreditsCard` (Task 2); `setVideosPlayedState(db, ids, played, nowMs)`; existing `AutoplayCard`, `AUTOPLAY_COUNTDOWN_SEC`, `checkAbLoop`, `sleepTimerRef`, `nextRef`, `autoplayEnabledRef`.
- Produces: `handleNavigateTo(target, opts?: { markCurrentPlayed?: boolean })`.

- [ ] **Step 1:** Add state/refs: `countdownSourceRef: 'end' | 'credits' | null`, `creditsCancelledRef`, `openedPastMarkRef`. Reset all three in `handleNavigateTo` and when `videoId` changes. Set `openedPastMarkRef` when the resume or `startMs` seek target is at or past `creditsMarkSec(duration, prefs.creditsSec)`.
- [ ] **Step 2:** In the once-per-second position update, when no countdown is running and `shouldShowCreditsCard({...})` is true, set `countdownSourceRef.current = 'credits'` and `setAutoplayCountdown(AUTOPLAY_COUNTDOWN_SEC)`. Do not pause playback. When a `'credits'` countdown is running and the position drops below the mark, clear the countdown without setting `creditsCancelledRef`.
- [ ] **Step 3:** `playToEnd` sets `countdownSourceRef.current = 'end'` where it starts today's countdown. If a `'credits'` countdown is still running at `playToEnd`, leave it running.
- [ ] **Step 4:** `AutoplayCard` `onCancel`: when the source is `'credits'`, set `creditsCancelledRef.current = true`. Countdown reaching 0 and `onPlayNow`: when the source is `'credits'`, call `handleNavigateTo(target, { markCurrentPlayed: true })`.
- [ ] **Step 5:** In `handleNavigateTo`, when `markCurrentPlayed` and `canPersist`: skip `flushProgress()` for the outgoing video and call `setVideosPlayedState(db, [currentVideoId], true, Date.now())` instead, so the later flush cannot overwrite position 0 with the credits position. Confirm by reading `flushProgress` that no unmount/cleanup path writes the old position afterwards; if one can, gate it on a `skipFlushForRef` holding that video id.
- [ ] **Step 6:** Run the full suite and `npx tsc --noEmit`; expect PASS.
- [ ] **Step 7:** Commit: `feat(player): bring the next-episode card forward to the credits mark`.

---

### Task 6: The show sheet, its entry points, and the credits nudge

**Files:**
- Create: `src/components/player/show-sheet.tsx`
- Modify: `src/app/player.tsx`, `src/app/group.tsx`
- Test: `src/components/player/__tests__/show-sheet.test.tsx`

**Interfaces:**
- Consumes: `useShowPrefs`, `captureCreditsSec`, `shouldNudgeCredits`, `SKIP_INTRO_OPTIONS`, `formatTime`.
- Produces:

```ts
interface ShowSheetProps {
  showTitle: string;
  prefs: ShowPrefs;
  globalIntroSec: number;
  /** Omit outside the player: hides the capture button. */
  capture?: { positionSec: number; durationSec: number };
  labels: { audio: string | null; subtitle: string | null; displayMode: string | null };
  onPatch: (p: ShowPrefsPatch) => void;
  onReset: () => void;
  onClose: () => void;
}
export function ShowSheet(props: ShowSheetProps): JSX.Element;
```

- [ ] **Step 1: Failing render tests:** title shows `showTitle`; intro chips are `Default (85s)`, `Off`, `60`, `85`, `90`, `120` and pressing `Off` calls `onPatch({ introSec: 0 })`, `Default (85s)` calls `onPatch({ introSec: null })`; with `capture` at 1200/1290 the `Credits start here` button is enabled and calls `onPatch({ creditsSec: 90 })`; at 600/1290 it is disabled; without `capture` it is absent; with `creditsSec: 92` the text `Next episode starts 1:32 before the end` and a `Clear` that calls `onPatch({ creditsSec: null })` are shown; remembered rows appear only for non-null `rate` / `audio` / `subtitle` / `displayMode`, each clear button patching that field to `null`; `Reset all` calls `onReset`.
- [ ] **Step 2:** Run; expect FAIL. Build the sheet on the `Modal` + backdrop pattern in `src/components/player/sleep-sheet.tsx`.
- [ ] **Step 3: Player entry.** Add one `ChromeButton` (MaterialIcons `live-tv`, size 22, white) to the chrome button row that holds the `subtitles` and rotate buttons in `player.tsx`, rendered only when `showKey !== null`. It opens the sheet with `capture` from the position/duration refs. Pause auto-hide of controls while the sheet is open, the way the tracks sheet does.
- [ ] **Step 4: Group entry.** In `src/app/group.tsx`, add `Show settings` to `overflowActions` when the group is a name group with two or more items; it opens `ShowSheet` without `capture`, driven by `useShowPrefs(group.key)`.
- [ ] **Step 5: Nudge.** In the user-pressed Next handler (not the autoplay path): before navigating, if `shouldNudgeCredits(position, duration, prefs)`, remember `{ showKey, creditsSec: captureCreditsSec(position, duration) }` and, after navigation, show a snackbar in the existing `MomentSnackbar` / `ResumeSnackbar` style with the exact copy from Global Constraints. `Set` calls `patch({ creditsSec })`; auto-dismiss or swipe calls `bumpNudge()`. Do not show it while the resume snackbar is visible; queue it behind.
- [ ] **Step 6:** Run the full suite and `npx tsc --noEmit`; expect PASS.
- [ ] **Step 7:** Commit: `feat(player): show settings sheet, group entry and credits nudge`.

---

### Task 7: Docs and device checklist

**Files:**
- Modify: `docs/HANDOFF.md` (status table row + one changelog bullet, per its update rule)

- [ ] **Step 1:** Add the row `Show memory + skip credits | ... | ✅ merged (device-verify pending)` and note migration v14.
- [ ] **Step 2:** Append this checklist to the PR description for the owner to run on a device; an agent cannot verify it:
  - Two episodes of one show: set 1.25×, pick a non-default audio track, turn subtitles off on episode 1; open episode 2 cold and confirm all three, plus the one-time toast.
  - A movie after that: plays at 1×, default audio, subtitles as before.
  - Set a credits mark; confirm the card appears with playback continuing, Cancel keeps it away after seeking back, and the real end still shows the card.
  - Let the credits countdown finish; confirm the episode shows as watched and does not offer to resume.
  - Player gesture regression sweep (double-tap zones, long-press boost, pinch, drag-scrub) with the new chrome button present.
- [ ] **Step 3:** Commit: `docs: record show memory and skip credits`.
