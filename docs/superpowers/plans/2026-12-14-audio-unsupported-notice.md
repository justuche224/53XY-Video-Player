# Unsupported Audio Notice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a video's audio is in a format the phone cannot decode, say which format failed and what is playing instead, and mark unplayable tracks in the tracks sheet.

**Architecture:** This is Phase 2 of the audio codec design only; software decoding (Phase 1) is separate later work. The patched `expo-video` reports two more facts per audio track: its codec MIME string and whether a renderer supports it. A pure module turns a track list into a display name per format and at most one notice. `src/app/player.tsx` shows that notice and the tracks sheet disables unsupported rows.

**Tech Stack:** Expo SDK 56, React Native 0.85, expo-video 56.1.4 on Media3 1.9.0 (built from source, patched through `patches/expo-video+56.1.4.patch`), Kotlin, Jest, TypeScript. Native change: the dev app must be rebuilt. No migration.

**Spec:** `docs/superpowers/specs/2026-12-14-audio-codec-fallback-design.md` (sections "Phase 2" and "Left to the builder")

## Global Constraints

- Read the exact versioned docs at https://docs.expo.dev/versions/v56.0.0/ before writing any code (project rule in `AGENTS.md`).
- Phase 2 only. Do not add any decoder dependency, do not change `DefaultRenderersFactory`, do not touch renderer modes.
- No change for files that already play: every existing native behaviour and every existing field of `AudioTrack` stays as it is. The two new fields are additive.
- "Can't be played" means the static per-track support flag only. No runtime decode-error handling.
- The trigger is: the file's default audio track (else its first) is unsupported.
- Copy, exact:
  - Another track is playing: `{FORMAT} audio isn't supported on this device — playing {LABEL} ({FORMAT2})`, e.g. `DTS audio isn't supported on this device — playing English (AAC)`.
  - No supported track: `This video's audio ({FORMAT}) can't be played on this device`.
  - Tracks sheet row for an unsupported track: the usual label followed by ` · {FORMAT} — not supported`.
- A track whose support flag is missing (an app build without the native change, or iOS) is treated as supported, so an old build shows no notice.
- The patch file is hand-built with `git diff --no-index` as described in `docs/HANDOFF.md` ("`patch-package` is set up…"); this project uses bun and has no npm lockfile, so `npx patch-package` cannot generate it. The existing hunks must be preserved byte for byte.
- Player chrome is fixed white (`ON_ARTWORK`); chrome buttons use `ChromeButton` / `PlayerPressableScale`, never `Pressable`. Player writes from callbacks go through `ignoreIfReleased`.
- Tests: `npx jest --watchman=false --testPathIgnorePatterns "/node_modules/|/\.claude/"` and `npx tsc --noEmit` must be clean.

## Review Focus

1. A file whose only audio track is supported (the normal case) must show no notice and no changed rows, including on a build where the new fields are absent.
2. A default track that is unsupported while a second, supported track plays must name both formats correctly, and must not fire again every time the track list event repeats for the same video.
3. Show memory must not select a remembered audio track that is unsupported, and the user must not be able to select one from the sheet.
4. An unknown MIME string must still produce a readable name, never `undefined` or an empty pair of brackets.
5. The patch must apply cleanly on a fresh `bun install` and the new code must actually be in the built app (a green Gradle build does not prove which source was compiled).

---

### Task 1: Native — report codec and support per audio track

**Files:**
- Modify (in `node_modules`, then regenerate the patch): `node_modules/expo-video/android/src/main/java/expo/modules/video/records/Tracks.kt`, `…/player/VideoPlayerAudioTracks.kt`, `node_modules/expo-video/build/VideoPlayer.types.d.ts`, `node_modules/expo-video/src/VideoPlayer.types.ts`
- Modify: `patches/expo-video+56.1.4.patch`

**Interfaces:**
- Produces, on every `AudioTrack` the module emits (`availableAudioTracks`, `audioTrack`, and both change events):
  ```ts
  /** Sample MIME type of the track, e.g. 'audio/vnd.dts'. Android only. */
  codec?: string | null;
  /** False when no renderer on this device can play the track. Android only. */
  isSupported?: boolean;
  ```
  Kotlin: `AudioTrack(…, @Field val codec: String?, @Field val isSupported: Boolean)`; `AudioTrack.fromFormat(format: Format?, isSupported: Boolean = true)`.

- [ ] **Step 1:** Save pristine copies of the four files (after `bun install`, which applies the current patch, the pristine state for diffing is the unpatched package: follow the HANDOFF method to obtain the originals of any file the patch already touches; `Tracks.kt` and `VideoPlayerAudioTracks.kt` are not yet in the patch).
- [ ] **Step 2:** In `Tracks.kt`, add the two fields to `AudioTrack` and set them in `fromFormat` (`codec = format.sampleMimeType`). In `VideoPlayerAudioTracks.onTracksChanged`, pass `group.isTrackSupported(i)`. Leave the `currentAudioTrack` getter using the default (`true`): a selected track is by definition one the player accepted.
- [ ] **Step 3:** Add the two optional fields, with the doc comments above, to the `AudioTrack` type in both `build/VideoPlayer.types.d.ts` and `src/VideoPlayer.types.ts`.
- [ ] **Step 4:** Regenerate `patches/expo-video+56.1.4.patch` by appending hunks for the changed files. Verify: `git diff --stat` shows only additions to the patch file for hunks that existed before; then, in a scratch copy of the package made from the original tarball (`npm pack expo-video@56.1.4` into the scratchpad directory, never into the repo), `patch -p1 --dry-run < patches/expo-video+56.1.4.patch` reports every hunk applied.
- [ ] **Step 5:** Compile: `cd android && ./gradlew :expo-video:compileDebugKotlin` → `BUILD SUCCESSFUL`. Then `npx tsc --noEmit` → clean.
- [ ] **Step 6:** Commit: `feat(native): report codec and support for each audio track`

### Task 2: Pure rules — format names and the notice

**Files:**
- Create: `src/player/audio-support.ts`, `src/player/__tests__/audio-support.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface AudioTrackInfo {
    id?: string; label: string; language: string;
    isDefault?: boolean; codec?: string | null; isSupported?: boolean;
  }
  export function audioFormatName(codec: string | null | undefined): string;
  export function isAudioTrackSupported(track: AudioTrackInfo): boolean; // missing flag => true
  export type AudioNotice =
    | { kind: 'fallback'; message: string }   // toast
    | { kind: 'none'; message: string };      // persistent, dismissible
  export function audioNotice(tracks: AudioTrackInfo[], playingId: string | null | undefined): AudioNotice | null;
  export function unsupportedSuffix(track: AudioTrackInfo): string | null; // ' · DTS — not supported' or null
  ```

- [ ] **Step 1: Write failing tests:**
  - `audioFormatName`: `audio/vnd.dts` → `DTS`; `audio/vnd.dts.hd` → `DTS-HD`; `audio/vnd.dts.hd;profile=lbr` → `DTS Express`; `audio/vnd.dts.uhd;profile=p2` → `DTS:X`; `audio/true-hd` → `TrueHD`; `audio/ac3` → `AC3`; `audio/eac3` → `E-AC3`; `audio/eac3-joc` → `E-AC3 Atmos`; `audio/ac4` → `AC-4`; `audio/mp4a-latm` → `AAC`; `audio/mpeg` → `MP3`; `audio/flac` → `FLAC`; `audio/opus` → `Opus`; `audio/vorbis` → `Vorbis`; `audio/alac` → `ALAC`; `audio/raw` → `PCM`; `audio/x-something` → `X-SOMETHING`; `null`, `undefined` and `''` → `Unknown format`. Matching is case-insensitive.
  - `isAudioTrackSupported`: flag `false` → false; `true` → true; missing → true.
  - `audioNotice`, with `en`/`ja` tracks labelled `English`/`Japanese`:
    - one supported AAC track → `null`.
    - tracks with no `isSupported` field at all → `null`.
    - default DTS unsupported, second AAC supported and playing → `{ kind: 'fallback', message: "DTS audio isn't supported on this device — playing English (AAC)" }`.
    - no track marked default, first unsupported, second playing → fallback, naming the first's format.
    - default supported, a non-default unsupported → `null`.
    - every track unsupported, default TrueHD → `{ kind: 'none', message: "This video's audio (TrueHD) can't be played on this device" }`.
    - default unsupported, another supported, but `playingId` null → fallback message naming the first supported track.
    - empty list → `null`.
  - `unsupportedSuffix`: unsupported DTS → `' · DTS — not supported'`; supported → `null`; unsupported with null codec → `' · Unknown format — not supported'`.
- [ ] **Step 2:** Run `npx jest --watchman=false --runTestsByPath src/player/__tests__/audio-support.test.ts`; expect FAIL (module missing).
- [ ] **Step 3:** Implement the module. Pure: no React, no imports. Check the MIME strings against Media3 1.9.0's `MimeTypes` constants and say in the report if any differs from the list above.
- [ ] **Step 4:** Run the test file, the full suite and `npx tsc --noEmit`; expect PASS.
- [ ] **Step 5:** Commit: `feat(player): name audio formats and decide the unsupported-audio notice`

### Task 3: Player notice, tracks sheet, and show memory

**Files:**
- Create: `src/components/player/audio-notice.tsx`, `src/components/__tests__/audio-notice.test.tsx`
- Modify: `src/components/player/tracks-sheet.tsx`, `src/app/player.tsx`

**Interfaces:**
- Consumes: everything Task 2 produces; `audioTracks`, the `availableAudioTracksChange` and `audioTrackChange` listeners, `showToast`, and the show-memory audio restore (`matchTrack(tracks, prefs.audio)`) in `player.tsx`.
- Produces: `export function AudioNotice(props: { message: string; onDismiss: () => void }): JSX.Element` — a persistent banner near the top of the player, with a close control labelled `Dismiss`.

- [ ] **Step 1: Write failing component tests:** `AudioNotice` renders its message and calls `onDismiss` when the control labelled `Dismiss` is pressed. `TracksSheet` with one supported and one unsupported audio track renders the unsupported row's label ending in ` · DTS — not supported`, and pressing that row does not call `onUserSelectAudio` and does not set `player.audioTrack`. Follow the mocking pattern of `src/components/__tests__/replay-line-button.test.tsx`.
- [ ] **Step 2:** Run them; expect FAIL.
- [ ] **Step 3:** Build `AudioNotice` (white-on-scrim, same visual family as the resume snackbar; `PlayerPressableScale` for the close control).
- [ ] **Step 4:** `TracksSheet`: for each audio track append `unsupportedSuffix(track)` to its label, render it in the sheet's existing disabled style, and ignore presses on it. Show the audio list when there is more than one track, as today.
- [ ] **Step 5:** `player.tsx`:
  - Compute the notice from `audioNotice(audioTracks, activeAudioTrackId)` once per opened video, after both the track list and the playing track are known (the `audioTrackChange` event, or the `player.audioTrack` getter if the event already fired). A ref keyed by `videoId` stops repeats. `fallback` → `showToast(message)`. `none` → state that renders `AudioNotice`; dismissing hides it for that video; changing video clears it.
  - In the show-memory audio restore, skip a matched track for which `isAudioTrackSupported` is false (leave the player's own choice).
  - Do not render `AudioNotice` while the screen is locked or in picture-in-picture.
- [ ] **Step 6:** Run the component tests, the full suite and `npx tsc --noEmit`; expect PASS.
- [ ] **Step 7:** Commit: `feat(player): say so when a video's audio can't be played`

### Task 4: Docs and device checklist

**Files:**
- Modify: `docs/HANDOFF.md` (status row, feature bullet, test count; follow the file's own update rule; note that the dev app must be rebuilt and that software decoding is still to come)
- Create: `docs/superpowers/plans/2026-12-14-audio-notice-device-checklist.md`

- [ ] **Step 1:** Add the HANDOFF row `Unsupported audio notice` with status `built (device-verify pending, needs a rebuild)` and a bullet covering the two new native fields, the trigger, the two messages and the tracks-sheet rows.
- [ ] **Step 2:** Create the checklist with these unchecked items:
  - Rebuild the dev app. Confirm the patch compiled in: `unzip -p <apk> 'classes*.dex' | strings | grep isSupported` finds the audio track field.
  - Fresh `bun install` applies `patches/expo-video+56.1.4.patch` with no rejected hunks.
  - An AAC-only file: no toast, no banner, no changed rows.
  - An MKV with DTS as the default track plus an AAC track: the toast names DTS and the playing track; sound plays; the DTS row is greyed with `· DTS — not supported` and cannot be picked.
  - An MKV with only TrueHD (or only DTS): the banner appears, names the format, can be dismissed, and does not come back on seek or rotate; it is gone on the next video.
  - A show whose remembered audio track is unsupported on this phone: the next episode opens on a playable track.
  - AC3 and E-AC3 files: record whether this phone decodes them (no notice expected if it does).
  - Banner does not overlap the top bar, the resume snackbar or the credits card, in portrait and landscape; hidden while locked and in picture-in-picture.
  - Regression: 10-bit HEVC start time, scrubbing, background audio, picture-in-picture, audio boost, speed change.
- [ ] **Step 3:** Commit: `docs: record the unsupported-audio notice`
