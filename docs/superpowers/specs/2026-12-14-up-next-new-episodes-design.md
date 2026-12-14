# Up Next shelf + new-episode badges — design

Date: 2026-12-14 · Status: awaiting approval · Order: 2 of 4 (migration v15)

## Intent

Home answers "what was I watching last?" with one hero. Someone following three
shows has to find the other two in the grid and work out which episode is next.
Home should answer "what do I watch next?" for every show in progress, and point
out when a show they follow has a new file.

## Goals

- A horizontal **Up next** shelf under the Home hero: one card per show in
  progress, showing the episode to watch next.
- A **new** marker on episodes that arrived recently in a show the user watches,
  visible on the shelf card, the show's card/row on Home, and the episode row in
  group detail.

## Non-goals

- Notifications for new episodes.
- Manually hiding a show from the shelf (stale shows age out instead).
- Movies and single videos (the hero and History cover those).
- Missing-episode gap detection, "time left in season" (separate ideas).

## Anti-goals

- A fresh install or a data clear must not badge the whole library as new.
- The shelf must not make Home slower to appear or scroll.

## How it works today

Home shows a hero (`continue` for the most recently played video, else `recent`),
then the grouped grid. Progress is read as a `ProgressMap` and refreshed on focus.
`videos.created_at` holds the file's creation time, which says nothing reliable
about when the file reached this device.

## Approaches

1. **Compute the shelf on read from the name groups and the progress map
   (chosen).** A pure function over data Home already loads; nothing to keep in
   sync. Fine at this library size (hundreds of videos).
2. **A materialised `up_next` table updated on every progress write.** Faster
   reads that are not needed, plus a second source of truth to keep correct.
   Rejected.
3. **Turn the hero into a swipeable carousel.** No new row, but only one show is
   visible at a time and the horizontal swipe competes with the tabs. Rejected.

## Design

### Up next rules — `buildUpNext(nameGroups, progress, now)`

Pure, unit-tested, in `src/library/up-next.ts`. Input groups are the filtered
name-mode groups, so hidden videos never appear.

- A show is a name group with two or more items.
- For each show, find the most recently played episode (latest `lastPlayedAt`).
  No played episode: the show is skipped.
- The up-next episode is:
  - that episode, if it is unfinished (`shouldResume`): kind `continue`, with a
    progress bar; otherwise
  - the first not-watched episode **after** it in the group's order: kind `next`.
    No wrap-around; if nothing follows, the show is skipped.
- Shows whose latest play is more than 60 days ago are skipped.
- Sorted by latest play, newest first; capped at 12.
- The show already shown in a `continue` hero is left out, so the hero and the
  first card never duplicate.

The shelf sits in the list header under the hero on both the Videos and Folders
tabs and is hidden when empty. It is always built from name groups.

### Card

Thumbnail, show title, episode label (`S02E05`), then either a progress bar with
time left, or the duration. A `NEW` chip when the episode is new. Tap plays it
with the show as the queue (`groupKey`, `mode: 'name'`). Long-press opens the
existing context actions.

### New episodes — migration v15

```sql
ALTER TABLE videos ADD COLUMN first_seen_at INTEGER NOT NULL DEFAULT 0;
```

- The scanner sets `first_seen_at = now` on insert only; the upsert's update
  clause leaves it alone. Existing rows keep 0, so nothing already in the library
  becomes new.
- `LibraryVideo` gains `firstSeenAt`.
- Pure `isNewEpisode(video, group, progress, now)`: true when `firstSeenAt` is
  within the last 14 days, the video has no progress row, and at least one other
  episode in the same show has been played. The last condition is what keeps a
  fresh install quiet.
- The marker clears when the episode is played or marked watched, or after 14 days.

Where it shows: `NEW` chip on the shelf card; a count chip (`2 new`) on the
show's card/row on Home; a dot beside the episode row in group detail.

## Testing

- Unit: `buildUpNext` (continue vs next, no wrap, 60-day cutoff, hero exclusion,
  cap, ordering), `isNewEpisode`, migration v15, scanner insert vs update.
- Device: shelf scroll inside the FlashList header; pull-to-refresh still works;
  drop a new episode file into a watched show and confirm the three markers.

## Left to the builder

- Card dimensions and the chip style, within the existing M3 Expressive tokens.
- Whether the shelf is a horizontal FlashList or a plain ScrollView (12 items max).

## Calls made without asking (please check)

- 60-day cutoff, 14-day "new" window, 12-card cap.
- No way to hide a show from the shelf by hand.
- No wrap-around to earlier skipped episodes.
