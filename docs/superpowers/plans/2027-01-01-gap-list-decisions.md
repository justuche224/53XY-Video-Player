# Gap list: decisions made while you were away

Nobody was there to ask, so these were decided during the build. Each one can still be changed.

## History

| Decision | What it costs |
|---|---|
| A file that goes missing is hidden, not deleted. After 30 days it is dropped, but only if nothing was saved about it. | A few extra rows in the database. |
| A file that comes back is recognised by its name and length: within 1 second in the same folder, 0.1 second in another. | A different encode in another folder starts fresh. |
| A name without a title, like `S01E01.mkv`, is only recognised in another folder when that folder belongs to the same show. | Copied elsewhere and deleted here, it starts fresh. |
| If Android rebuilds its media index, a new video can take over a deleted one's history when it gets the same id and is within 0.1 second of it. | One wrong position, very rarely. |
| Up Next counts the episodes you deleted but never offers them. | Delete a half-watched episode and the show moves on to the next one. |
| A film replaced by another copy of the same name counts as a show while the old copy is remembered. | It gets a show sheet of its own. |
| Nothing is saved for a video that never loaded. | Opening one for under a second no longer puts it in History. |

## Backup

| Decision | What it costs |
|---|---|
| It is saved in `53XY/` in shared storage, at most once a day. | It needs All files access. |
| The daily backup never replaces a file from another install. | After a reinstall it waits until you restore or replace that file. The page says so. |
| When Android puts an older copy of the app's data back, newer history in the file is added without asking. | None found. |
| The dev, preview and release apps each have their own file. | Moving history from one to another means renaming the file by hand. |
| Restoring only adds. | Something you removed since the last backup comes back. |
| Theme, filters, hidden folders and player options are left out. | Set them again after a reinstall. |
| Cleared history leaves the backup within a day too. | A mistake can only be undone until then. |
| A crash at the instant the file is replaced can lose it. | A day without a backup. The library itself is safe. |

## Player

| Decision | What it costs |
|---|---|
| In picture-in-picture the next episode starts at once, without the 5-second card, because timers stop there. | Less time to stop it. The sleep timer, A–B repeat and the autoplay setting still do. |
| Background audio without picture-in-picture still stops at the end of an episode. | As before. |
| The minutes sleep timer now also works with the app off screen, fade included. | Nothing. It was silently ignored there before. |
| The speed button has six steps. | More taps to get back to 1×. |
| A next episode that can't play stays black in picture-in-picture. | The reason only shows once you open the app. |
| Built-in subtitle lines that belong at the top are shown at the bottom. | The same as for loaded files. |

## Chapters

| Decision | What it costs |
|---|---|
| A file's own chapters beat the show's marks. Skip Intro turned off beats both. | Nothing. |
| Credits chapters only apply to shows. Intro chapters apply to any video. | A film never offers the next video from its credits. |
| A chapter list that is damaged anywhere is ignored as a whole. | That file uses the show's marks. |
| A chapter called `Ending` does not count as credits, because it can be the last scene. | Anime files that use it still need a mark. |
| When something follows the credits, the show's credits mark is not used for that episode. | The next one starts at the very end. |
| A scene inside one long `Credits` chapter can't be detected. | It is skipped after the 5-second card, unless you cancel. |

## Library, search and storage

| Decision | What it costs |
|---|---|
| Only `.ts`, `.mts`, `.m2ts` and `.m2t` files without a length are checked for being code. Files that can't be read are kept. | An odd code file may still show. |
| Search lists at most 20 episodes, from two characters on. | Type more to narrow it down. |
| Free up space leaves out videos you are watching again and hidden folders. | They don't count towards the total. |

## Project

- `android/` has to be regenerated before the next build. The library then turns with the phone, which is the December 15 landscape work.
- There is no lint step, because the repo has no ESLint config.
- The README still describes v1.0.0.

## Small things left for later

- Renaming a show's group by hand leaves its deleted episodes in the old group, so the show can leave Up Next until you play an episode.
- After restoring on a fresh install, some episodes can show a NEW badge again. A playlist that is already on the phone keeps its own order.
- Searching `boston legal 2` finds nothing. `boston legal e2` does.

## Not built

- Sound in a format the phone can't decode.
- Chapters in MP4 files.
- Tapping the playback notification does not bring the app back.
