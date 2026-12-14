# Unsupported Audio Notice Device Checklist

Run these checks on an Android device. The dev app must be rebuilt first; on an old build no notice appears.

- [ ] Rebuild the dev app. Confirm the patch compiled in: `unzip -p <apk> 'classes*.dex' | strings | grep isSupported` finds the audio track field.
- [ ] A fresh `bun install` applies `patches/expo-video+56.1.4.patch` with no rejected hunks.
- [ ] An AAC-only file: no toast, no banner, no changed rows.
- [ ] An MKV with DTS as the default track plus an AAC track: the toast names DTS and the playing track; sound plays; the DTS row is greyed with `· DTS — not supported` and cannot be picked.
- [ ] An MKV with only TrueHD (or only DTS): the banner appears, names the format, can be dismissed, and does not come back on seek or rotate; it is gone on the next video.
- [ ] A show whose remembered audio track is unsupported on this phone: the next episode opens on a playable track.
- [ ] AC3 and E-AC3 files: record whether this phone decodes them (no notice expected if it does).
- [ ] The banner does not overlap the top bar, the resume snackbar or the credits card, in portrait and landscape; it is hidden while locked and in picture-in-picture.
- [ ] Regression: 10-bit HEVC start time, scrubbing, background audio, picture-in-picture, audio boost, speed change.

## Additional checks

- [ ] On a phone slow to report what is playing, the fallback toast still names the right track (the notice waits 1500 ms, then names the first supported track).
- [ ] A show with a remembered supported audio track plus an unsupported default track: the toast names the track that ends up playing.
- [ ] Tapping a greyed-out audio row does nothing and the tracks sheet stays open.
- [ ] The banner sits below the top bar and is readable over bright video.
- [ ] Autoplay into the next episode shows the notice once for that episode, and not for an episode whose audio plays.
