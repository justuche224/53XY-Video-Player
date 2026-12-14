# Unsupported Audio Notice Device Checklist

Run these checks on an Android device. The dev app must be rebuilt first; on an old build no notice appears.

- [ ] Rebuild the dev app. Confirm the patch is in: with a DTS file open, the DTS row in the tracks sheet is greyed with its format named (an unpatched build shows no format and no greying).
- [ ] A fresh `bun install` applies `patches/expo-video+56.1.4.patch` with no rejected hunks.
- [ ] An AAC-only file: no toast, no banner, no changed rows.
- [ ] An MKV with DTS as the default track plus an AAC track: the toast names DTS and the playing track; sound plays; the DTS row is greyed with `· DTS — not supported` and cannot be picked.
- [ ] An MKV with only TrueHD (or only DTS): the banner appears, names the format, can be dismissed, and does not come back on seek or rotate; it is gone on the next video.
- [ ] A show whose remembered audio track is unsupported on this phone: the next episode opens on a playable track.
- [ ] AC3 and E-AC3 files: record whether this phone decodes them (no notice expected if it does).
- [ ] The banner does not overlap the top bar, the resume snackbar or the credits card, in portrait and landscape; it is hidden while locked and in picture-in-picture.
- [ ] Regression: 10-bit HEVC start time, scrubbing, background audio, picture-in-picture, audio boost, speed change.

## Additional checks

- [ ] On a phone slow to report what is playing, the fallback toast still names the track actually heard (the notice waits 1500 ms, then names the track the player selected).
- [ ] A show with a remembered supported audio track plus an unsupported default track: the toast names the track that ends up playing.
- [ ] Tapping a greyed-out audio row does nothing and the tracks sheet stays open.
- [ ] The banner sits below the top bar and is readable over bright video.
- [ ] Autoplay into the next episode shows the notice once for that episode, and not for an episode whose audio plays.

## Additional checks from the final review

- [ ] Files that exceed what the decoder declares (7.1 E-AC3 or AAC, 96/192 kHz FLAC, 8-channel Opus): sound plays, no notice, the row can be picked.
- [ ] No false notice on HE-AAC v2, xHE-AAC, MP2, Vorbis, Opus, PCM and AAC 5.1 files.
- [ ] An unsupported default track followed by supported tracks in several languages, with the phone-language track not first: the toast names the track actually heard.
- [ ] On the rebuilt app, picking an audio track in the sheet still switches audio, and show memory still restores a remembered track on the next episode.
- [ ] A remembered language whose first match is unsupported but a later one is playable: the playable one is chosen.
- [ ] A resumed video with a DTS default plus AAC: the toast does not cover the resume snackbar. On a show with a remembered speed, both the audio toast and the "applied" toast are seen, one after the other.
- [ ] A video with no audio track: no toast, no banner, sheet unchanged.
- [ ] A single unsupported track: the sheet shows audio boost only, and boost on a silent video does no harm.
- [ ] Autoplay into a DTS-only episode while locked, in picture-in-picture and with the screen off: the banner is there on return and gone after the following episode.
- [ ] A DTS-only file opened from a file manager, then a second external file replacing it: each gets its own correct notice.
- [ ] HDMI, USB-C or Bluetooth output connected and disconnected mid-video: no stale banner or rows.
- [ ] TalkBack: the greyed row reads as disabled, and the banner and its Dismiss control are reachable.
- [ ] Long row labels in portrait still show the format name.
- [ ] Banner against the zoom HUD, coach card, skip-intro button and display cutout in both orientations; a tap on the banner body does not trigger a seek gesture.
