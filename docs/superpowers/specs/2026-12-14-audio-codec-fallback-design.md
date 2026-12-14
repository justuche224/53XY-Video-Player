# Audio codec fallback — design

Date: 2026-12-14 · Status: awaiting approval · Order: 4 of 4 (native; no migration)

## Intent

Many MKV files carry audio the phone has no decoder for (DTS, DTS-HD, TrueHD, and
on some devices AC3/E-AC3). The video plays with no sound and no explanation,
which is the main reason someone keeps a second player installed. The app should
play that audio, and when it truly cannot, say so.

## Goals

- Audio formats the device cannot decode are decoded in software.
- When no audio track can be played at all, the player says which format failed
  and offers the other audio tracks if there are any.
- No change for files that already play.

## Non-goals

- Software **video** decoding (the parked libVLC work).
- Audio passthrough to receivers, spatial audio.
- A user-facing decoder switch.

## Anti-goals

- Higher battery use or sync drift on files that play fine today: platform
  decoders must stay first choice.
- A licence the MIT-licensed app cannot ship under.
- A large APK increase (budget: about 2 MB per ABI).

## How it works today

`expo-video` 56.1.4 builds its player on Media3 **1.9.0** with
`DefaultRenderersFactory(context).forceEnableMediaCodecAsynchronousQueueing()
.setEnableDecoderFallback(true)`
(`node_modules/expo-video/android/src/main/java/expo/modules/video/player/VideoPlayer.kt:64`).
No extension renderers are enabled, so only platform codecs are used. The module
is already built from source (`expo.autolinking.buildFromSource`) and already
patched via `patches/expo-video+56.1.4.patch`, hand-built as documented in
`docs/HANDOFF.md`. The JS `AudioTrack` type exposes language/label/name only, not
codec or whether the device supports it.

## Approaches

1. **Media3 FFmpeg audio extension as a fallback renderer (chosen).** Add an
   FFmpeg audio decoder and set
   `EXTENSION_RENDERER_MODE_ON`, which tries platform decoders first and uses
   FFmpeg only when none can handle the track. Small patch, small binary, same
   player, same audio session (so the audio-boost module keeps working).
2. **libVLC fallback engine.** Also fixes exotic video codecs, but is the large
   native effort already parked: new Fabric view, engine abstraction, big APK.
   Rejected for this problem.
3. **Detect and explain only.** Tell the user the format is unsupported. Cheap and
   honest, but the audio still does not play. Kept as part of the chosen design
   for the cases FFmpeg cannot cover, not as the whole answer.

## Design

### Licence finding (owner decision required)

The ready-made artifact, `org.jellyfin.media3:media3-ffmpeg-decoder:1.9.0+1`,
matches expo-video's Media3 1.9.0 and is only about 2.9 MB across all ABIs, but
its Maven POM declares **GPL v3.0**. This app is MIT, so it cannot ship that
artifact as things stand. Three ways forward:

- **(a) Build it ourselves.** Media3's official `decoder_ffmpeg` extension
  (Apache 2.0) against an LGPL FFmpeg configured with audio decoders only (ac3,
  eac3, dca, truehd, mlp, plus flac/vorbis/opus/alac as a safety net). Keeps MIT.
  Costs an NDK cross-compile workstream: a build script in the repo, prebuilt
  AARs committed under a local Maven directory so `eas build --local` does not
  need the NDK toolchain, arm64-v8a + armeabi-v7a + x86_64 (the last for the
  emulator), LGPL notices in Settings → About.
- **(b) Relicense the app to GPL v3** and use the Jellyfin artifact as a one-line
  dependency.
- **(c) Ship Phase 2 only** (below) and defer software decoding.

Recommendation: **(c) now, then (a)** as its own piece of work.

### Phase 1 — software audio decoding (after the licence decision)

- **Dependency:** the FFmpeg decoder AAR from (a) or (b), added in expo-video's
  `android/build.gradle` through the existing patch file. Its Media3 version must
  equal the one expo-video pins (1.9.0 today).
- **Patch:** add
  `.setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON)`
  to the renderers factory. `ON` (not `PREFER`) keeps platform decoders first.
- **R8:** `DefaultRenderersFactory` loads `FfmpegAudioRenderer` by reflection.
  Confirm the consumer rules keep it; if not, add a keep rule through
  `expo-build-properties`. Verify on the minified arm64 release build.
- **ABI splits:** confirm the native library lands in each of the three APKs
  produced by `plugins/withAbiSplits.js`.
- **Media3 version coupling:** when an Expo upgrade moves expo-video to a newer
  Media3, the decoder must move with it. Record this in `docs/HANDOFF.md`.

### Phase 2 — say so when audio cannot play

- Extend the expo-video patch so each audio track reports its codec/MIME string
  and whether a renderer supports it (Media3's per-track format support in
  `Tracks.Group`). Surface both on the JS `AudioTrack` type.
- "Can't be played" means this static flag only. Runtime decode failures on odd
  profiles are out of scope: catching them needs error recovery inside the
  patched player and risks playback that works today.
- ExoPlayer already skips unsupported audio tracks silently, so there is no
  "selected track failed" event. The trigger is: the file's default (else first)
  audio track is unsupported.
  - Another track is supported and playing: toast `DTS audio isn't supported on
    this device — playing English (AAC)`.
  - No track is supported: a persistent, dismissible notice `This video's audio
    (TrueHD) can't be played on this device`.
- In the tracks sheet, unsupported audio tracks are shown disabled with the
  format named.
- Once Phase 1 is in, these notices fire only for formats FFmpeg was not built
  with, which is the intended outcome.

Phase 2 ships first and does not depend on the licence decision.

## Testing

- A small set of sample files, kept outside the repo: DTS, DTS-HD MA, AC3, E-AC3,
  TrueHD, plus an AAC control. Each must produce sound on the S22 and on the
  emulator.
- Regression: the 10-bit HEVC startup-latency fix, scrubbing, background audio,
  PiP, audio boost above 100%, speed with pitch preservation.
- A/V sync check on a long DTS file (start, after a seek, after 20 minutes).
- Battery/CPU spot check that an AAC file still uses the platform decoder.
- None of this can be verified by an agent; it needs a device run.

## Left to the builder

- How the patch file is regenerated (the hand-built `git diff --no-index` method
  in `docs/HANDOFF.md`).
- Exact wording and placement of the Phase 2 notice.

## Calls made without asking (please check)

- Fallback only (`ON`), never preferring FFmpeg over the platform decoder.
- No setting to turn software decoding off.
- Phase 2 covers statically unsupported formats only, not runtime decode errors.
