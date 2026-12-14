# Up Next shelf + new-episode badges device checklist

Run these checks on an Android device.

- [ ] Upgrade an existing install: no episode is marked new; the shelf lists shows in progress, newest first, never repeating the hero's episode.
- [ ] Finish an episode, return Home: the shelf card moves to the next episode.
- [ ] Copy a new episode file into a show you have watched, pull to refresh: `NEW` on the shelf card, `1 new` on the show's card in grid and list layouts, and a marker on the episode row; play it and all three clear.
- [ ] Copy a file into a show you have never opened: no marker anywhere.
- [ ] Shelf scrolls horizontally without triggering the tab swipe or pull-to-refresh; it is hidden while searching and present on the Folders tab.
- [ ] Tapping a shelf card plays with next/prev following the show.
- [ ] Light and dark themes: chips are legible over bright thumbnails.

## Additional checks from the final review

- [ ] Finish an episode with autoplay off and return Home: the hero shows the finished episode and the shelf shows the same show's next episode.
- [ ] Let the credits-skip countdown finish, then exit a few seconds into the next episode: the hero shows that episode, the shelf has no duplicate card, and the skipped-credits episode shows as watched.
- [ ] Open an episode for 2-3 seconds and back out, for a show that is not the hero: the shelf offers that same episode, not the one after.
- [ ] Fresh install or cleared data: scan, play one episode of a show; no NEW or "N new" anywhere.
- [ ] Cold start: watch for the grid jumping down when the shelf appears after progress loads, and check the spacing between the hero's bottom edge and the "Up next" heading.
- [ ] Home, Mark as played on a whole show: it leaves the shelf at once. Mark one season played in group detail, go back: the shelf shows the next season's first episode.
- [ ] Mark as unplayed on a recently arrived episode: NEW returns; confirm that is acceptable.
- [ ] Rename or move a watched show's file, pull to refresh: note whether it reappears as NEW.
- [ ] Type in search with the shelf visible, then clear: the shelf hides and returns without the list losing scroll position; typing stays smooth with 12 cards.
- [ ] Grid card "N new" chip height and legibility; a group that has both a progress bar and a chip; list-row chip alignment where there is no overline; a selected card's overlay over the chip.
- [ ] Group detail opened from the Folders tab: NEW appears on the right episodes.
- [ ] Shelf with 12 cards: thumbnails fill in without stalling the first scroll; a horizontal fling does not start a pull-to-refresh.
- [ ] Start long-press selection in the grid, then tap a shelf card: it plays; decide whether that is acceptable.
- [ ] Upgrade from a v14 database: migration v15 applies once, the library loads, nothing is marked new.

## Device run, 2026-12-14 (Galaxy S22, Android 16, dev build, driven over adb)

Synthetic 11-minute test shows were used alongside the existing library. Passed:

- Existing install upgraded in place: the library loaded and nothing was marked new.
- The shelf lists shows in progress, newest first, and never repeats the hero's episode.
- With an episode just finished, the hero shows it and the shelf's first card is the same show's next episode.
- After a credits advance and an exit seconds into the next episode: the hero is that episode, no duplicate card, the skipped episode is watched.
- New files in a show never opened: no marker.
- New episode copied into a watched show, then pull to refresh: `NEW` on the shelf card, `1 new` on the show in list and grid layouts and on its folder card, `NEW` on the episode row; all clear once it is played.
- An episode opened for about 3 seconds (not the hero's show) is offered again as the same episode.
- Mark as played on a whole show from Home removes it from the shelf at once.
- The shelf is present on the Folders tab and hidden while searching; a horizontal swipe on it did not switch tabs or start a refresh.
- Tapping a shelf card plays that episode with next and previous following the show.
- Chips are legible over bright thumbnails in the dark theme.

Not run: fresh install or cleared data (would wipe the phone's real library data), light theme, a 12-card shelf, rename or move of a watched file, Mark as unplayed on a new episode, marking one season played, selection mode then a shelf tap, cold-start layout jump, group detail opened from the Folders tab.

Observations: after clearing a one-result search the Home list is left scrolled away from the top; the hero labels a finished episode "CONTINUE" with a full bar, and Mark as played on a show makes its last episode the hero; in group detail the floating back and settings buttons overlap the title once the list is scrolled.
