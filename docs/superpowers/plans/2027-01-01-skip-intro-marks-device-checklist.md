# Skip intro marks + custom lengths device checklist

Run these checks on an Android device. The change is JS-only, so a reload is enough.

- [ ] On a show with a cold open: open the show sheet, tap `Intro starts here` as the theme starts and `Intro ends here` as it ends. The sheet reads `Intro M:SS – M:SS`.
- [ ] Next episode: the `Skip Intro` pill appears at the start mark without touching the screen, and tapping it lands on the end mark.
- [ ] Tap the screen during the intro: the pill moves up above the bottom bar and still works.
- [ ] Don't tap: the pill disappears at the end mark. Seek back into the intro: it comes back. After a skip it stays gone for that episode.
- [ ] Lock the screen during the intro: no pill. Swipe to picture-in-picture during the intro: no pill.
- [ ] Subtitles on during the intro, controls hidden: subtitle lines sit above the resting pill (they lift as they do for the controls) and drop back once the intro ends.
- [ ] From the show's page (group screen overflow → the show sheet): `Set intro times` with 2:10 and 3:35 saves a mark that the player then uses.
- [ ] `Edit` prefills the current mark. `Clear` removes the mark and keeps the length chip.
- [ ] A shorter episode (e.g. a special) whose length ends before the mark does: the pill behaves as before (first 5 minutes, jumps by the length).
- [ ] Settings → Player → Skip intro → `Custom…` → 1:47. The chip reads `+1:47`. On an unmarked show, Skip Intro jumps 107 seconds, and the show sheet's default chip reads `Default (107s)`.
- [ ] Opening either dialog from the show sheet: the sheet goes away while the dialog is open, with no stacked sheets. Back or `Cancel` brings the sheet back. `Set` saves and brings the sheet back.
- [ ] The number pad appears for both boxes, and typing 75 seconds keeps `Set` dimmed.
- [ ] In landscape, typing in the dialog keeps the dialog and its labels visible (no full-screen keyboard).
- [ ] Gesture sweep with the resting pill on screen: double-tap right zone, long-press boost, drag-scrub along the bottom.
