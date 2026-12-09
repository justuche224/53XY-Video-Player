# v1.2 Signature Differentiators — Implementation Plan

> Four high-value features that play directly to 53XY's unique strengths (JS-parsed external subtitles, durable Moments, and local Expo native modules).
> Tracks 1 & 2 are pure JS/TS (no native rebuild, no SQLite schema migration).
> Tracks 3 & 4 add two small, self-contained Android Kotlin modules (`modules/clip-exporter` and `modules/audio-boost`) plus a minimal `audioSessionId` getter in `patches/expo-video+56.1.4.patch` (requires Android prebuild/rebuild).

---

## Track 1: Subtitle Script Search & Jump (JS-only)

### Scope
- Search all loaded external subtitle cues (`.srt` / `.vtt` / `.ass`) by dialogue text from inside the player.
- Auto-highlight the cue nearest the current playback position and show delay-adjusted timestamps (`startMs + delayMs`).
- Tapping any matching line seeks straight to that cue's start time and closes the sheet.

### Files
- **New:** `src/subtitles/search-cues.ts` — pure `searchCues(cues, query, delayMs)` and `findNearestCueIndex(cues, positionMs, delayMs)`.
- **New:** `src/subtitles/__tests__/search-cues.test.ts` — Jest unit tests (case-insensitive match, empty query returns all cues, delay offset adjustment, nearest-cue lookup).
- **Edit:** `src/subtitles/use-subtitles.ts` — expose `cues: readonly Cue[]` on `UseSubtitles`.
- **New:** `src/components/player/subtitle-search-sheet.tsx` — modal sheet with `SearchBar`, `FlashList` of cues (timestamp pill + dialogue text, active cue accent), and tap-to-seek callback.
- **Edit:** `src/components/player/tracks-sheet.tsx` — add `"Search dialogue…"` row when `subtitles.cues.length > 0`.
- **Edit:** `src/app/player.tsx` — manage `subtitleSearchVisible`, pause playback while searching (resuming if it was playing, same pattern as `MomentNoteSheet`), and seek on cue tap.

---

## Track 2: Subtitle Styling & Dual Subtitles (JS-only)

### Scope
1. **Subtitle Styling** — customizable:
   - Text size: `S | M | L | XL` (reuses existing `subtitle_text_size` setting key)
   - Background box opacity: `Off (0) | Soft (0.45) | Dark (0.75)`
   - Vertical position: `Low | Default | High`
   - Bold weight toggle
   - Live preview box in `Settings → Player`.
2. **Dual Subtitles** — optional secondary external subtitle track (from folder candidates or SAF file picker) rendered stacked above the primary line in a slightly smaller, softly muted style, sharing the same 150ms cue clock.

### Files
- **New:** `src/subtitles/subtitle-style.ts` — pure `SubtitleStyle` type, defaults, option arrays, parsers, and `resolveSubtitleBottomOffset(lifted, position, bottomInset)`.
- **New:** `src/subtitles/__tests__/subtitle-style.test.ts` — Jest unit tests.
- **New:** `src/subtitles/use-subtitle-style.ts` — settings-backed hook (persists `subtitle_text_size`, `subtitle.bgOpacity`, `subtitle.position`, `subtitle.bold`).
- **Edit:** `src/subtitles/use-subtitles.ts` — add secondary external subtitle state (`secondaryActive`, `secondaryText`, `selectSecondaryCandidate`, `pickSecondaryFromFile`, `clearSecondarySubtitle`) evaluated on the existing 150ms cue clock and reset on video switch.
- **Edit:** `src/components/player/subtitle-overlay.tsx` — accept `styleConfig: SubtitleStyle` and optional `secondaryText?: string`; render styled primary + stacked secondary line.
- **Edit:** `src/components/player/tracks-sheet.tsx` — add `"Secondary subtitle (Dual)"` picker section when a primary external subtitle is active.
- **Edit:** `src/app/settings/player.tsx` — expand the Subtitle section with Size, Background, Position, Bold controls and a live preview box.
- **Edit:** `src/app/player.tsx` — wire `useSubtitleStyle()` and `subtitles.secondaryText` into `SubtitleOverlay`.

---

## Track 3: Interactive Moments on Seekbar + Short Clip Export (JS + `modules/clip-exporter`)

### Scope
1. **Interactive Moments in Player (JS)**:
   - While scrubbing across a saved Moment tick on `Seekbar`, `PreviewBubble` displays the saved Moment's note (1–2 lines) beneath the timestamp.
   - Compact prev/next Moment jump pills in the player controls when the current video has 1+ saved Moments.
2. **Lossless Short Clip Export (Native `modules/clip-exporter` + JS)**:
   - Standalone Expo Android module `modules/clip-exporter` using Android's `MediaExtractor` + `MediaMuxer` (keyframe-aligned remux, zero FFmpeg APK bloat, atomic temp-file write, runs on `appContext.backgroundCoroutineScope`).
   - Export a `5s`, `10s`, or `15s` MP4 clip centered on a saved Moment from `src/app/moment.tsx`, then share it or save it to the `53XY` gallery album.

### Files
- **New:** `src/player/moment-nav.ts` + `src/player/__tests__/moment-nav.test.ts` — pure `nearestMomentForScrub(moments, targetSec, durationSec)` and `adjacentMoment(moments, currentSec, dir)`.
- **New:** `src/moments/clip-range.ts` + `src/moments/__tests__/clip-range.test.ts` — pure `computeClipRange(positionMs, durationMs, lengthSec)` clamping `[startMs, endMs]` within `[0, durationMs]`.
- **New:** `modules/clip-exporter/` — `expo-module.config.json`, `android/build.gradle`, `android/src/main/AndroidManifest.xml`, `android/src/main/java/expo/modules/clipexporter/ClipExporterModule.kt`, `src/ClipExporterModule.ts`, `src/ClipExporterModule.web.ts`.
- **New:** `src/native/clip-exporter.ts` — typed JS wrapper.
- **Edit:** `src/components/player/preview-bubble.tsx` — optional `momentNote?: string | null` prop rendered cleanly below the timestamp.
- **Edit:** `src/components/player/seekbar.tsx` — optional `momentNoteFor?: (sec: number) => string | null` passed into `PreviewBubble`.
- **Edit:** `src/components/player/bottom-bar.tsx` & `src/app/player.tsx` — wire `momentNoteFor` and prev/next Moment jump buttons when `videoMoments.length > 0`.
- **Edit:** `src/app/moment.tsx` — add `"Export clip"` action sheet (`5s / 10s / 15s`) calling `ClipExporter.exportClip(...)` + share / save-to-gallery.

---

## Track 4: Audio Boost (>100%) (Native `modules/audio-boost` + `expo-video` session ID + JS)

### Scope
- Boost quiet video rips from `Off` up to `+15 dB` (`Off | +3 dB | +6 dB | +9 dB | +12 dB | +15 dB`) using Android's native `LoudnessEnhancer` attached directly to ExoPlayer's `audioSessionId`.
- Accessible directly from `TracksSheet` (always shown under Audio, even on single-track videos) and persisted globally in `settings`.
- Cleanly releases `LoudnessEnhancer` on player switch / unmount / boost set to `0`.

### Files
- **New:** `modules/audio-boost/` — `expo-module.config.json`, `android/build.gradle`, `android/src/main/AndroidManifest.xml`, `android/src/main/java/expo/modules/audioboost/AudioBoostModule.kt`, `src/AudioBoostModule.ts`, `src/AudioBoostModule.web.ts`.
- **New:** `src/native/audio-boost.ts` — typed JS wrapper.
- **Edit:** `patches/expo-video+56.1.4.patch` (and live `node_modules/expo-video` copy) — expose `audioSessionId: Int` on `VideoPlayer` so `AudioBoostModule` binds to the exact ExoPlayer session.
- **New:** `src/player/audio-boost.ts` + `src/player/__tests__/audio-boost.test.ts` — pure boost levels (`0, 300, 600, 900, 1200, 1500` mB), parsing, and label formatting (`Off`, `+3 dB`, …).
- **New:** `src/player/use-audio-boost.ts` — persisted hook + effect syncing `AudioBoost.setBoost(sessionId, gainMb)` and releasing on cleanup.
- **Edit:** `src/components/player/tracks-sheet.tsx` & `src/app/player.tsx` — render Audio Boost chip selector in `TracksSheet` and wire `useAudioBoost(player)`.

---

## Execution Order (Codex Subagent Waves)

To avoid overlapping edits to `player.tsx`, `tracks-sheet.tsx`, and `use-subtitles.ts`:
- **Wave 1 (Parallel, 100% disjoint files):**
  - Worker A: Track 1 pure logic + `SubtitleSearchSheet` (`search-cues.ts`, `search-cues.test.ts`, `subtitle-search-sheet.tsx`)
  - Worker B: Track 2 pure logic + styling hook + `SubtitleOverlay` + `settings/player.tsx` (`subtitle-style.ts`, `subtitle-style.test.ts`, `use-subtitle-style.ts`, `subtitle-overlay.tsx`, `settings/player.tsx`)
  - Worker C: Track 3 native module + pure helpers + `moment.tsx` (`modules/clip-exporter/**`, `src/native/clip-exporter.ts`, `moment-nav.ts`, `clip-range.ts`, tests, `preview-bubble.tsx`, `moment.tsx`)
  - Worker D: Track 4 native module + `expo-video` patch + pure helpers + hook (`modules/audio-boost/**`, `src/native/audio-boost.ts`, `patches/expo-video+56.1.4.patch`, `audio-boost.ts`, `use-audio-boost.ts`, tests)
- **Wave 2 (Sequential wiring into shared files):**
  - Worker E: Wire Tracks 1 & 2 into `use-subtitles.ts`, `tracks-sheet.tsx`, and `player.tsx`
  - Worker F: Wire Tracks 3 & 4 into `seekbar.tsx`, `bottom-bar.tsx`, `tracks-sheet.tsx`, and `player.tsx`
- **Verification:** `tsc --noEmit` + full `jest --watchAll=false` suite. Native tracks (3 & 4) also require `APP_VARIANT=development npx expo prebuild --clean -p android && npm run android` for device verification.
