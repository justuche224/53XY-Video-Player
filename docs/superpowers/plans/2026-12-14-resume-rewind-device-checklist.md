# Resume Rewind and "What did they say?" Device Checklist

Run these checks on an Android device.

- [ ] Close and reopen within 2 minutes, five times: the position does not move back.
- [ ] Reopen after 5 minutes: resumes 3 seconds earlier; the snackbar shows the earlier time.
- [ ] A video last played over a week ago resumes 30 seconds earlier.
- [ ] A video stopped at 0:08 and reopened a day later starts at 0:00.
- [ ] Setting off: resumes at the exact saved position.
- [ ] Restart and a moment's "Play from here" are not rewound.
- [ ] Button with an embedded-subtitle episode, subtitles off: rewinds 10 seconds, subtitles appear, then go off just after the original point; reopening the tracks sheet still shows Off; the next episode opens with subtitles off.
- [ ] Button with a sidecar `.srt` and subtitles off: same behaviour.
- [ ] Button with subtitles already on: rewinds only; subtitles stay on afterwards.
- [ ] Button with no subtitles at all: rewinds, toast once.
- [ ] Press twice quickly: rewinds 20 seconds in total; subtitles still go off at the first point.
- [ ] While active: drag the seek bar (subtitles go off); pick a subtitle track by hand (your choice stays).
- [ ] While active: skip to the next episode (no subtitles carried over).
- [ ] Bottom bar fits in portrait on a narrow phone with A-B, picture mode and speed.
- [ ] Gesture regression sweep (double-tap, long-press boost, pinch, drag-scrub) with the new button present.

## Additional checks from the final review

- [ ] Tiers the checklist skips: reopen after about 2 hours (10 seconds) and after 2 days (20 seconds).
- [ ] Open after a day, close within 2 seconds, repeat the next day: the saved position has not moved back.
- [ ] Show with a credits mark longer than 5% of the runtime: stop just past the mark, reopen a day later; the credits card must not auto-advance.
- [ ] Next episode with its own saved position, reached by autoplay and by the next button: rewound by its own tier; next then previous within 2 minutes: no rewind.
- [ ] Setting turned off, app killed, cold open: exact position.
- [ ] Button pressed in the last second of a video, then replay from the end: no subtitles left on.
- [ ] Button during the credits countdown and during the end-of-video countdown.
- [ ] Button with an A–B loop active, pressed near B.
- [ ] Button at 2× and during a long-press boost: subtitles do not switch off right after the press.
- [ ] Button while paused, then play; button, then the sleep timer pauses, then resume.
- [ ] Button, then lock; button, then enter PiP; button, then background with background audio and return: subtitles are off afterwards and the tracks sheet shows Off.
- [ ] Show remembered as "subtitles off" with a sidecar present: press, let it end, go to the next episode: still off, no sidecar auto-loaded.
- [ ] Button within the first second of a video opening (a show with a sidecar; an embedded-subtitle show with subtitles remembered on).
- [ ] Embedded primary off with a secondary external subtitle on: press rewinds only.
- [ ] While a temporary sidecar is on: adjust the delay bar; tap the external Off row in the tracks sheet; jump from subtitle search.
- [ ] Unreadable or empty sidecar: press shows the error and nothing sticks.
- [ ] TalkBack reads "What did they say?, button" and activates it; other chrome buttons are unchanged.
