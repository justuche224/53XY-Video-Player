# Second-Pass Audit Fixes — Implementation Plan

> Spec: `docs/superpowers/specs/2026-12-10-second-pass-audit-fixes-design.md`
> Execute in 4 focused tasks (disjoint files across Tasks 1–3; Task 4 verifies everything).
> Note: `AGENTS.md` — this is Expo SDK 56. Do not add dependencies or DB migrations.

---

## Task 1: Native Android Modules & `expo-video` Patch

### 1.1 `modules/clip-exporter/android/src/main/java/expo/modules/clipexporter/ClipExporterModule.kt`
- Validate `startMs.isFinite() && endMs.isFinite() && startMs >= 0.0 && endMs > startMs`.
- Wrap `format.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE)` in `runCatching`; clamp initial buffer to `MAX_BUFFER_SIZE = 16 * 1024 * 1024`.
- Make `buffer` mutable (`var buffer = ByteBuffer.allocate(...)`). On API 28+ (`Build.VERSION.SDK_INT >= Build.VERSION_CODES.P`), check `val needed = extractor.sampleSize.toInt()`; if `needed > buffer.capacity()`, reallocate up to `MAX_BUFFER_SIZE` (throw `IOException` if a single sample exceeds `MAX_BUFFER_SIZE`).
- Track `sawVideoTrack`: if `sawVideoTrack && !hasVideo`, throw `IOException("Video codec is not supported for MP4 clip export")`.
- Immediately check `if (trackIndex in finishedTracks) { extractor.advance(); continue }` before reading sample data (prevents dangling B-frames after a skipped P-frame).
- When `hasVideo` is true, wait for the first video sample with `(extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC) != 0` to set `baseTimeUs`, skipping earlier pre-roll samples (`sampleTimeUs < baseTimeUs`). Track `lastPtsByTrack` and skip non-monotonic audio samples (`pts < lastAudioPts`).
- Fix URI handling: return `Uri.fromFile(destFile).toString()`; only call `Uri.decode` when `startsWith("file://")` (falling back to raw path if decoded path doesn't exist), and pass paths starting with `/` directly to `setDataSource(path)`.

### 1.2 `modules/clip-exporter/src/ClipExporterModule.ts` & `src/native/clip-exporter.ts`
- Switch `ClipExporterModule.ts` to `requireOptionalNativeModule<ClipExporterModule>('ClipExporter')`.
- In `src/native/clip-exporter.ts`, expose `isAvailable(): boolean` and reject cleanly in `exportClip(...)` if the native module is absent (matching `src/native/audio-boost.ts`).

### 1.3 `modules/audio-boost/android/src/main/java/expo/modules/audioboost/AudioBoostModule.kt`
- In `setBoost`, if an existing cached `LoudnessEnhancer` throws `RuntimeException`, call `releaseSessionLocked(sessionId)` and retry once with a freshly created `LoudnessEnhancer(sessionId)`.

### 1.4 `patches/expo-video+56.1.4.patch` (and matching live `node_modules/expo-video` files)
- `DataSourceUtils.kt`: add `override fun getResponseHeaders(): Map<String, List<String>> = delegate.responseHeaders` to `BufferedDataSource`.
- `PictureInPictureManager.kt`:
  - In `layoutForPiPEnter`, use `rootViewChildrenOriginalVisibility.putIfAbsent(child, child.visibility)`.
  - In `onPictureInPictureStop`, call `layoutForPiPExit(currentPiPViewCandidate.get())` unconditionally (even if the weak ref is null).
- Update `patches/expo-video+56.1.4.patch` to include these hunks and verify with `patch --dry-run -R -p1 < patches/expo-video+56.1.4.patch`.

---

## Task 2: Player, Subtitles & External Intents

### 2.1 `src/app/_layout.tsx`
- In `ExternalIntentHandler.openVideo`, if `current?.name === 'player'`, call `router.replace(...)` instead of `router.push(...)` so consecutive external videos never stack two live players.
- Gate `<OnboardingGate />` inside `LibraryOnboardingGate` on `initialIntentResolved` (set once `Linking.getInitialURL()` settles) so a fresh-install cold-start external video intent isn't overridden by `/onboarding`.

### 2.2 `src/player/use-player-prefs.ts` & `src/subtitles/use-subtitle-style.ts`
- Refactor each hook to load all 4 settings in a single `useFocusEffect` via `Promise.all` and commit them in one `setState` call (keeping an `editVersionRef` guard so in-flight loads never overwrite newer user edits).

### 2.3 `src/player/use-audio-boost.ts`
- Export `available = Platform.OS === 'android' && AudioBoost.isAvailable()` on the hook return value.
- Subscribe to `playingChange` and `audioTrackChange` in addition to `statusChange` and `sourceLoad`.
- Track `appliedRef = useRef<{ sessionId: number; gainMb: number } | null>(null)` to skip redundant native `setBoost` calls when unchanged; clear on release/session change.
- In `readAudioSessionId`, catch all errors (not only `isReleasedObjectError`) and return `0`.

### 2.4 `src/subtitles/use-subtitles.ts`
- In `applyLoad`, if `secondaryActive` matches the newly loaded primary (`uri === secondaryActive.uri` or non-null `relativePath === secondaryActive.relativePath`), call `clearSecondarySubtitle()`.

### 2.5 `src/components/player/subtitle-search-sheet.tsx`
- Read `activeIndex` from a ref and use `didScrollOnOpenRef` so `scrollToIndex` runs once when opened (or when search is cleared), never on late `timeUpdate` ticks.
- Set `KeyboardAvoidingView` `behavior={Platform.OS === 'ios' ? 'padding' : undefined}` and `maxHeight: '85%'` so landscape Android keyboards don't push the header off-screen.

### 2.6 `src/components/player/bottom-bar.tsx`
- Add `numberOfLines={1}` and `allowFontScaling={false}` to time and chip `<Text>` elements; tighten `rightControls` gap/padding slightly so portrait 360dp screens don't clip the speed chip when moment jump buttons are shown.

### 2.7 `src/app/player.tsx`
- Conditionally mount `{subtitleSearchVisible && <SubtitleSearchSheet ... />}` (instead of always mounted).
- In `handleToggleAbLoop`, read live `player.currentTime` inside `ignoreIfReleased` (falling back to `lastPositionSecRef.current`).
- In `checkAbLoop`, skip non-ended loop-back when `!player.playing` and enforce a 350ms seek cooldown ref (`lastLoopSeekAtRef`) after issuing a seek.
- Only pass `onSelectAudioBoost` to `<TracksSheet />` when `audioBoost.available` is `true`.

---

## Task 3: Moments Clip Export, Library, Filters, Seasons & Settings

### 3.1 `src/moments/clip-range.ts` & `src/moments/__tests__/clip-range.test.ts`
- Guard `Number.isFinite(lengthSec)` and `durationMs !== null && Math.round(durationMs) > 0`; add unit test for `durationMs = 0.4`.

### 3.2 `src/app/moment.tsx`
- Add synchronous `exportingRef`, `savingRef`, `mountedRef`, and `activeMomentIdRef` guards; disable `onDelete` while `exportingClip`; hide/disable `"Export clip"` when `!ClipExporter.isAvailable()`.
- Delete the cached temp clip file after `MediaLibrary.Asset.create(uri)` succeeds and when closing the `"Clip ready"` modal without sharing.

### 3.3 `src/library/filter-settings.tsx`
- Keep a `filterRef` synced with state + `editVersionRef` mount guard so `addNamePattern`, `removeNamePattern`, and `toggleFolder` compute `next` and call `persistArr` **outside** `setFilter(...)`.
- Attach `.catch((e) => console.warn('[filter-settings] persist failed:', e))` to all SQLite writes (`persistMs`, `persistArr`, `applyPreset`, `setFolderMode`).

### 3.4 `src/app/settings/hidden-folders.tsx`
- Merge any folder paths in `filter.ignoredFolders` not present in `allVideos` into `folderEntries` with `count: 0` (basename as `name`) so stale selections in `"Only show selected"` mode remain visible and removable.
- Show a `"Clear selection"` action when `filter.ignoredFolders.length > 0`.

### 3.5 `src/app/(tabs)/index.tsx`
- Clear `selectedKeys` in `onMode` and when `query` changes; compute `selectedGroups` from `visible` (not `groups`).
- Wrap `FlashList` `extraData` in `useMemo(() => ({ selectedKeys, progress, layout }), [selectedKeys, progress, layout])`.
- In `handleToggleWatched`, add an in-flight ref guard + `try/catch` (`Alert.alert` on error) and refresh `resumeTarget` via `getHistory(db)` + `resolveLastPlayed`.

### 3.6 `src/app/group.tsx`
- Wrap `extraData` in `useMemo` and `renderItem` / `toggleSeason` / `updateWatchState` in `useCallback`.
- When `toggleSeason` collapses a season, prune that season's episode IDs from `selectedIds`.
- In `updateWatchState`, refresh `resume` via `getHistory(db)` + `resolveLastPlayed`, guarded by `isMountedRef`.
- Derive `handlePlay` selected video order from `seasonRows` (episode rows) so folder-mode playback matches visual season order.

### 3.7 `src/app/settings/player.tsx` & `src/app/settings/library-filters.tsx`
- `settings/player.tsx`: add `numberOfLines={1}` + `adjustsFontSizeToFit` on `PlayerSettingChips` labels; guard `ToastAndroid.show` with `Platform.OS === 'android'`; add an in-flight ref guard to `onRestore`.
- `settings/library-filters.tsx`: show a brief inline warning when `filter.minDurationMs != null && filter.maxDurationMs != null && filter.minDurationMs > filter.maxDurationMs`.

---

## Task 4: Verification Checklist
1. `patch --dry-run -R -p1 < patches/expo-video+56.1.4.patch` — exits 0 cleanly.
2. `./node_modules/.bin/tsc --noEmit` — 0 errors.
3. `./node_modules/.bin/jest --watchAll=false` — all test suites pass.
4. `git diff --check` — no whitespace/conflict issues.
