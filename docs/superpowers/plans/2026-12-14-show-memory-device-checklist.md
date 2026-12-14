# Show memory + skip credits device checklist

Run these checks on an Android device.

- [ ] Two episodes of one show: set 1.25×, pick a non-default audio track, turn subtitles off on episode 1; open episode 2 cold and confirm all three, plus the one-time toast.
- [ ] A movie after that: plays at 1×, default audio, subtitles as before.
- [ ] Set a credits mark; confirm the card appears with playback continuing, Cancel keeps it away after seeking back, and the real end still shows the card.
- [ ] Let the credits countdown finish; confirm the episode shows as watched and does not offer to resume.
- [ ] Player gesture regression sweep (double-tap zones, long-press boost, pinch, drag-scrub) with the new chrome button present.

## Additional checks from the final review

- [ ] Credits: pause during the countdown, then resume.
- [ ] Credits: seek back before the mark and cross it again.
- [ ] Credits: Cancel, then seek back.
- [ ] Credits: a mark shorter than 5 seconds, so the file ends mid-countdown.
- [ ] Credits: last episode (no next) shows no card.
- [ ] Credits: autoplay-next setting off shows no card.
- [ ] Sleep: end-of-video sleep timer armed before the mark, and during the countdown.
- [ ] Sleep: a minutes timer expiring during the countdown.
- [ ] A–B loop spanning the mark.
- [ ] Background play on: lock or go home during the countdown, then return past the mark.
- [ ] Swipe to PiP during the countdown.
- [ ] Resume past the mark, then Restart: the card can appear again.
- [ ] A moment's "Play from here" past the mark.
- [ ] Cold-start deep link straight into an episode: show values apply, with no speed or picture jump.
- [ ] After a credits advance: group row shows watched, History is correct, Home resume targets the new episode, Prev back to the old one starts at 0.
- [ ] Queue of show A, then a movie, then show B: speed restores for the movie, B does not inherit A's speed, the toast appears once.
- [ ] "Remember speed" off: no show speed is applied or saved.
- [ ] Long-press boost held while the show speed applies at load.
- [ ] Untagged tracks matched by position; two same-language tracks matched by name; an episode missing the remembered language.
- [ ] The applied toast never overlaps the resume snackbar.
- [ ] Show with sidecar .srt files: external Off is remembered, with no flash of auto-loaded subtitles on the next episode.
- [ ] A per-episode picked subtitle file still loads; picking a file clears the show's Off.
- [ ] Upgrade an existing install (database v13) with data; a video that had embedded subtitles off still opens with them off.
- [ ] Show sheet: landscape scrolls; Android back closes it; controls do not auto-hide and PiP does not auto-enter while it is open; tap "Credits start here" and confirm the card does not start under the sheet; Reset all.
- [ ] Group screen: settings button placement over the hero in light and dark; hidden in selection mode; absent for folder groups and single-item groups; values are fresh after returning from the player.
- [ ] An episode set to Fit keeps Fit when the show remembers another picture mode.
- [ ] Nudge: tap Next past 90%; it queues behind the resume snackbar; Set works; it stops after two ignores; swiping it away does not scrub or toggle controls; rotate while it or the next-episode card is showing.

## Device run, 2026-12-14 (Galaxy S22, Android 16, dev build, driven over adb)

Synthetic 11-minute test shows were used. Passed:

- Episode 2 opened cold with the show's speed, Japanese audio and subtitles off, plus the one-time toast.
- A movie afterwards played at 1×, default audio, with no show button.
- A second show opened at 1× and did not inherit the first show's speed.
- Credits mark: card appears at the mark with playback continuing; the countdown advances and marks the episode watched.
- Cancel removes the card; it stays away after seeking back across the mark; the real end still shows the card and advances (also across a season boundary).
- Resuming past the mark shows no card; after Restart the card can appear again.
- Pause during the countdown hides the card and does not advance; resume restarts it at 5.
- Opening the tracks sheet during the countdown holds the advance; the card restarts at 5 after closing.
- Last episode of the show shows no card.
- Previous after a credits advance starts the earlier episode at 0.
- Sidecar .srt show: external Off is remembered on the next episode with no flash of subtitles.
- Next past 90% on a show with no mark shows the nudge on the next episode.
- Show sheet: lists remembered values; Android back closes it and stays in the player. The group settings button is absent in selection mode.

Not run (need hands on the phone, special files, or a settings change): gesture sweep (double-tap, boost, pinch), a mark under 5 seconds, autoplay off, sleep timers, A–B loop, lock or background during the countdown, PiP, a moment's "Play from here", cold-start deep link, History after an advance, a mixed queue, "Remember speed" off, untagged or same-language tracks, a picked subtitle file, upgrade from a v13 database with embedded subtitles off, landscape, Reset all, light theme, Fit per episode, the nudge's Set action and its two-ignore limit.

Observations: the applied toast sits over the left end of the seek bar; the toast did not name the speed when the speed was already in effect; no toast was seen on the sidecar show's second episode.
