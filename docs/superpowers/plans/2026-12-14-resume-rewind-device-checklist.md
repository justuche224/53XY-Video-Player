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
