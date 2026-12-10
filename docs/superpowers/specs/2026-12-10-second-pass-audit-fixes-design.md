# Second-Pass Audit Fixes — Design Spec

> Context: Post-v1.1/v1.2 hardening pass addressing verified bugs, native Android edge cases, and performance bottlenecks discovered after shipping Tracks 1–5 (v1.1), Tracks 1–4 (v1.2), and the PiP fix.

## Goals
1. Eliminate native crashes and media corruption in `ClipExporterModule`, `AudioBoostModule`, and `patches/expo-video+56.1.4.patch`.
2. Fix navigation/lifecycle races (`ExternalIntentHandler`, `SubtitleSearchSheet`, A–B loop, dual-subtitle collision, `moment.tsx` clip export).
3. Fix library/filter state bugs (stale folder whitelist blanking the library, stale `selectedKeys`, side effects inside React state updaters, FlashList `extraData` churn, collapsed-season phantom selections, stale hero `resume`).
4. Reduce player mount/focus overhead by batching SQLite preference reads and tightening narrow-screen layouts.

## Non-Goals
- No new user-facing features or SQLite schema migrations.
- No changes to existing test contracts (only additive tests for the fixed edge cases).

## Design Decisions by Area

### 1. Native Android Modules & `expo-video` Patch
- **`ClipExporterModule.kt`**:
  - Dynamically resize `ByteBuffer` on API 28+ using `extractor.sampleSize` (capped at `16 * 1024 * 1024` bytes) instead of failing on >1 MB 4K keyframes; wrap `KEY_MAX_INPUT_SIZE` reads in `runCatching`.
  - Anchor `baseTimeUs` to the first video sync frame (`SAMPLE_FLAG_SYNC`) when a video track is present, dropping pre-roll audio/non-sync samples with `sampleTimeUs < baseTimeUs` and enforcing monotonic audio PTS.
  - Skip any sample whose `trackIndex in finishedTracks` immediately after resolving `muxerTrack` (prevents dangling B-frames after a skipped P-frame).
  - Fail explicitly (`IOException`) if a video track was detected in the source but could not be added to `MediaMuxer` (prevents silent audio-only MP4 export).
  - Return `Uri.fromFile(destFile).toString()`; only `Uri.decode` when `startsWith("file://")` (falling back to raw path if decoded path doesn't exist); reject `startMs < 0.0 || endMs <= startMs`.
- **`ClipExporterModule.ts` & `src/native/clip-exporter.ts`**:
  - Use `requireOptionalNativeModule('ClipExporter')` and expose `ClipExporter.isAvailable()` (matching `AudioBoost`).
- **`AudioBoostModule.kt`**:
  - If a cached `LoudnessEnhancer` throws `RuntimeException` in `setBoost`, release it and retry once with a fresh `LoudnessEnhancer(sessionId)`.
- **`patches/expo-video+56.1.4.patch` (and live `node_modules/expo-video`)**:
  - `BufferedDataSource`: override `getResponseHeaders(): Map<String, List<String>> = delegate.responseHeaders`.
  - `PictureInPictureManager.kt`: use `rootViewChildrenOriginalVisibility.putIfAbsent(child, child.visibility)` in `layoutForPiPEnter`, and call `layoutForPiPExit(currentPiPViewCandidate.get())` unconditionally in `onPictureInPictureStop()`.

### 2. Player, Subtitles & External Intents
- **`_layout.tsx` (`ExternalIntentHandler` & `LibraryOnboardingGate`)**:
  - Use `router.replace(...)` instead of `router.push(...)` when `current?.name === 'player'` so consecutive external video intents never stack two live players with dual audio.
  - Gate `<OnboardingGate />` until `Linking.getInitialURL()` has been checked so onboarding never overrides a cold-start external video intent.
- **`player.tsx` & `subtitle-search-sheet.tsx`**:
  - Conditionally mount `{subtitleSearchVisible && <SubtitleSearchSheet ... />}` so the hidden sheet doesn't re-render at 1Hz on `timeUpdate`.
  - Scroll to `activeIndex` once on open (`didScrollOnOpenRef`) rather than on trailing `activeIndex` updates.
  - Use `Platform.OS === 'ios' ? 'padding' : undefined` (with `maxHeight: '85%'`) on `SubtitleSearchSheet`'s `KeyboardAvoidingView` so landscape Android keyboards don't push the search bar off-screen.
- **A–B loop (`player.tsx`)**:
  - Read live `player.currentTime` via `ignoreIfReleased` in `handleToggleAbLoop` (fallback `lastPositionSecRef.current`).
  - Skip non-ended loop-back when `!player.playing`, and enforce a 350ms seek cooldown ref so async ExoPlayer seeks don't double-trigger.
- **Audio Boost (`use-audio-boost.ts`, `player.tsx`)**:
  - Expose `available = Platform.OS === 'android' && AudioBoost.isAvailable()`, subscribe to `playingChange` + `audioTrackChange`, track `appliedRef` (`{ sessionId, gainMb }`) to avoid redundant native calls, catch all errors in `readAudioSessionId`, and hide the Audio Boost UI in `TracksSheet` when `!audioBoost.available`.
- **Dual subtitles (`use-subtitles.ts`)**:
  - In `applyLoad`, clear secondary subtitle if `secondaryActive` matches the newly loaded primary `uri` or `relativePath`.
- **SQLite read batching (`use-player-prefs.ts`, `use-subtitle-style.ts`)**:
  - Replace 4 separate `useFocusEffect` hooks with a single `useFocusEffect` using `Promise.all` and one `setState` commit.
- **`BottomBar` (`bottom-bar.tsx`)**:
  - Add `numberOfLines={1}` + `allowFontScaling={false}` on time/chip text and tighten gaps/padding so portrait 360dp phones don't clip the speed chip when moment jump pills are visible.

### 3. Moments Clip Export (`moment.tsx`, `clip-range.ts`)
- Add synchronous `useRef` re-entrancy locks (`exportingRef`, `savingRef`) and a `mountedRef` + `activeMomentIdRef` guard after every `await`; disable `onDelete` while exporting; hide/disable Export Clip when `!ClipExporter.isAvailable()`.
- Clean up temporary exported MP4s in `Paths.cache/clips/` after saving to gallery or dismissing the "Clip ready" modal without sharing.
- In `clip-range.ts`, check `Math.round(durationMs) > 0` and `Number.isFinite(lengthSec)`.

### 4. Library, Filters, Seasons & Settings
- **`hidden-folders.tsx`**: Include any paths in `filter.ignoredFolders` missing from `allVideos` (with `count: 0`) so stale entries in `"Only show selected"` mode remain visible and removable; add a "Clear selection" action when `filter.ignoredFolders.length > 0`.
- **`index.tsx`**: Clear `selectedKeys` in `onMode` and when `query` changes; filter `selectedGroups` from `visible`; memoize `extraData`; refresh `resumeTarget` after `handleToggleWatched` and add an in-flight ref lock + `try/catch`.
- **`filter-settings.tsx`**: Move SQLite persistence calls out of `setFilter((f) => ...)` using a synced ref + `editVersion` mount guard, and attach `.catch()` to all DB writes.
- **`group.tsx`**: Memoize `extraData` and `renderItem`; prune collapsed season episode IDs from `selectedIds` in `toggleSeason`; refresh `resume` after `updateWatchState` with a mounted-ref guard; derive `handlePlay` queue order from `seasonRows`.
- **`settings/player.tsx`**: Add `numberOfLines={1}` + `adjustsFontSizeToFit` on `PlayerSettingChips` labels, guard `ToastAndroid` with `Platform.OS === 'android'`, and add an in-flight guard to `onRestore`.
- **`settings/library-filters.tsx`**: Show an inline warning when `minDurationMs > maxDurationMs`.
