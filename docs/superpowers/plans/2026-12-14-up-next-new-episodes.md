# Up Next Shelf + New-Episode Badges Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. The owner has chosen Codex subagents as the implementers.

**Goal:** A Home shelf showing the next episode of every show in progress, and a "new" marker on episodes that recently arrived in a show the user watches.

**Architecture:** Everything is computed on read by pure functions in `src/library/up-next.ts` from data Home already loads (name groups + the progress map). One new column, `videos.first_seen_at`, records when the scanner first saw a file. UI is one new shelf component plus a badge prop on the existing card/row components.

**Tech Stack:** Expo SDK 56, React Native 0.85, expo-sqlite, FlashList, Jest (`jest-expo`), TypeScript.

**Spec:** `docs/superpowers/specs/2026-12-14-up-next-new-episodes-design.md`

## Global Constraints

- Read https://docs.expo.dev/versions/v56.0.0/ before writing any Expo SDK code (`AGENTS.md`). Verify types against `node_modules/<pkg>/build/*.d.ts`.
- Work on branch `feat/up-next`, created from `main`. Never commit to `main`.
- Migration number is **15**. `LATEST_VERSION` becomes 15.
- JS-only: no native module or `patches/` changes.
- Tests: `npx jest --testPathIgnorePatterns "/node_modules/|/\.claude/" <path>`. Types: `npx tsc --noEmit`. Both clean at the end of every task.
- Exact values: stale cutoff **60 days**, new window **14 days**, shelf cap **12**. A show is a **name-mode** group with **2 or more** items.
- The shelf is always built from name groups, on both the Videos and Folders tabs, and is hidden when empty.
- A fresh install or data clear must badge nothing as new.
- Exact copy: shelf heading `Up next`; chip `NEW`; group count chip `N new` (e.g. `2 new`).
- Use existing design tokens (`useTheme`, `RADIUS`, `AppText`); no new colours.

## Review Focus

Each has a test in Task 2.

1. Fresh install: every file first seen now, no progress anywhere: nothing is new, shelf is empty.
2. Rows from before the migration (`firstSeenAt` 0 or undefined): never new.
3. The most recently played episode is the last one and is finished: the show is not on the shelf (no wrap-around).
4. Two episodes with the same `lastPlayedAt` (bulk "Mark as played"): the later one in group order counts as most recent.
5. A new file in a show whose earlier episodes are all finished: the show returns to the shelf with that file, marked new.

---

### Task 1: Migration v15, `firstSeenAt`, and `lastPlayedAt` on progress entries

**Files:**
- Modify: `src/db/schema.ts`, `src/db/video-row.ts`, `src/db/videos-repo.ts`, `src/db/progress-repo.ts`, `src/library/types.ts`, `src/library/library-provider.tsx`
- Test: `src/db/__tests__/schema.test.ts`, `src/db/__tests__/video-row.test.ts`, `src/db/__tests__/videos-repo.test.ts` (create if absent), `src/db/__tests__/progress.test.ts` or the existing progress-repo test file that covers `getProgressMap`

**Interfaces:**
- Produces:

```ts
// src/library/types.ts
export interface LibraryVideo { /* existing fields */ firstSeenAt?: number }   // ms; absent or 0 = unknown
// src/db/video-row.ts
export interface VideoRow { /* existing */ first_seen_at?: number }
// src/db/videos-repo.ts
export function upsertVideos(db: SQLiteDatabase, videos: LibraryVideo[], nowMs: number): Promise<void>;
// src/db/progress-repo.ts
export interface ProgressEntry { positionMs: number; percent: number; completed: boolean; lastPlayedAt: number }
```

- [ ] **Step 1: Failing tests.**
  - `schema.test.ts`: `LATEST_VERSION === 15`; v15 `up` contains `ALTER TABLE videos ADD COLUMN first_seen_at INTEGER NOT NULL DEFAULT 0`.
  - `video-row.test.ts`: `fromVideoRow({ ...row, first_seen_at: 123 }).firstSeenAt === 123`; a row without the column gives `firstSeenAt === 0`.
  - `videos-repo.test.ts` (fake db recording SQL and params, as in `progress-repo-subtitle.test.ts`): `upsertVideos(db, [v], 999)` issues an INSERT whose column list includes `first_seen_at` and whose params end with `999`, and whose `ON CONFLICT ... DO UPDATE SET` clause does **not** mention `first_seen_at`.
  - `getProgressMap` returns `lastPlayedAt` from `last_played_at` for each entry.
- [ ] **Step 2:** Run them; expect FAIL.
- [ ] **Step 3:** Implement. Add migration 15 and bump `LATEST_VERSION`. `fromVideoRow` maps `first_seen_at ?? 0`. `toVideoRow` does not need to emit it. `upsertVideos` takes `nowMs` and writes it on insert only. `getProgressMap` and `getProgressForVideo` select and map `last_played_at`. Update the one caller in `library-provider.tsx` to pass `Date.now()`. Fix any `ProgressEntry` literals in tests and code that `tsc` now rejects by adding `lastPlayedAt`.
- [ ] **Step 4:** Run the full suite and `npx tsc --noEmit`; expect PASS.
- [ ] **Step 5:** Commit: `feat(db): record when a video was first seen (migration v15)`.

---

### Task 2: Pure up-next and new-episode logic

**Files:**
- Create: `src/library/up-next.ts`
- Test: `src/library/__tests__/up-next.test.ts`

**Interfaces:**
- Consumes: `Group`, `LibraryVideo`, `ProgressMap` / `ProgressEntry.lastPlayedAt` (Task 1), `shouldResume` from `@/player/resume`.
- Produces:

```ts
export const UP_NEXT_STALE_MS = 60 * 24 * 60 * 60 * 1000;
export const UP_NEXT_LIMIT = 12;
export const NEW_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

export interface UpNextItem {
  group: Group;
  video: LibraryVideo;
  kind: 'continue' | 'next';
  percent: number;          // 0 for kind 'next'
  isNew: boolean;
  lastPlayedAt: number;     // the show's latest play
}
export function newEpisodeIds(nameGroups: Group[], progress: ProgressMap, nowMs: number): Set<string>;
export function buildUpNext(
  nameGroups: Group[], progress: ProgressMap, nowMs: number,
  opts?: { excludeGroupKey?: string | null },
): UpNextItem[];
```

Rules (from the spec, restated exactly):
- Only groups with `kind === 'name'` and `items.length >= 2`.
- "Played" means the video has a progress entry. The show's most recent episode is the played item with the greatest `lastPlayedAt`; on a tie, the one later in `group.items` order. No played item: skip the show.
- If that episode satisfies `shouldResume(positionMs, percent)`: `kind: 'continue'`, `percent` from its entry.
- Otherwise the first item **after** it in `group.items` whose entry is absent or `completed === false`: `kind: 'next'`. None: skip the show.
- Skip shows whose latest `lastPlayedAt` is more than `UP_NEXT_STALE_MS` before `nowMs`.
- Skip the group whose key equals `opts.excludeGroupKey`.
- Sort by show `lastPlayedAt` descending; return at most `UP_NEXT_LIMIT`.
- A video id is new when: its group is a show (as above); `firstSeenAt` is a number greater than 0 and `nowMs - firstSeenAt <= NEW_WINDOW_MS`; it has no progress entry; and at least one **other** item in the same group has a progress entry. `UpNextItem.isNew` is membership in that set.

- [ ] **Step 1: Failing tests** (build fixtures with a small `video(id, firstSeenAt?)` / `entry(lastPlayedAt, percent, completed, positionMs)` helper; `NOW = 1_000_000_000_000`):
  - continue: ep2 at 40% played most recently returns `{ video: ep2, kind: 'continue', percent: 0.4 }`.
  - next: ep2 completed most recently, ep3 unplayed returns `{ video: ep3, kind: 'next', percent: 0 }`.
  - next skips a completed ep3 and returns ep4.
  - no wrap: ep3 (last) completed most recently, ep1 unplayed returns `[]` (Review Focus 3).
  - tie: ep1 and ep2 both completed with equal `lastPlayedAt`, ep3 unplayed returns ep3 (Review Focus 4).
  - one-item group and `kind: 'folder'` group are skipped.
  - stale: latest play at `NOW - UP_NEXT_STALE_MS - 1` is skipped; at exactly `NOW - UP_NEXT_STALE_MS` is kept.
  - `excludeGroupKey` removes that show only.
  - ordering by `lastPlayedAt` descending across three shows; 13 qualifying shows return 12.
  - `newEpisodeIds`: fresh install (all `firstSeenAt = NOW`, empty progress) is empty (Review Focus 1); `firstSeenAt` 0 and undefined are never new (Review Focus 2); ep3 first seen `NOW - 1 day` with ep1 played is new; the same at `NOW - NEW_WINDOW_MS - 1` is not; a new file that itself has a progress entry is not.
  - Review Focus 5: ep1 and ep2 completed, ep3 first seen yesterday and unplayed: `buildUpNext` returns ep3 with `isNew: true`.
- [ ] **Step 2:** Run; expect FAIL (module missing). Implement.
- [ ] **Step 3:** Run the test file and `npx tsc --noEmit`; expect PASS.
- [ ] **Step 4:** Commit: `feat(library): pure up-next and new-episode logic`.

---

### Task 3: The Up next shelf on Home

**Files:**
- Create: `src/components/up-next-shelf.tsx`
- Modify: `src/app/(tabs)/index.tsx`
- Test: `src/components/__tests__/up-next-shelf.test.tsx`

**Interfaces:**
- Consumes: `buildUpNext`, `UpNextItem` (Task 2); `VideoThumbnail`, `ProgressBar`, `AppText`, `PressableScale`, `formatEpisodeLabel`, `parseEpisode`, `formatTime`.
- Produces:

```ts
export function UpNextShelf(props: {
  items: UpNextItem[];
  onPlay: (item: UpNextItem) => void;
  onLongPress?: (item: UpNextItem) => void;
}): JSX.Element | null;   // null when items is empty
```

Card content, top to bottom: 16:9 thumbnail (card width 160) with a `NEW` chip at its top-left when `item.isNew` and a `ProgressBar` along its bottom edge when `kind === 'continue'`; show title (`item.group.title`, one line); meta line: the episode label (e.g. `S02E05`, omitted when unparseable) followed by ` · ` and either `<time> left` for `continue` (same computation as `HomeHero`) or the formatted duration for `next`.

- [ ] **Step 1: Failing render tests:** empty `items` renders nothing; a `continue` item shows the group title, `S02E05` and text ending in `left`; a `next` item with `isNew` shows `NEW`; pressing a card calls `onPlay` with that item; the heading `Up next` is present when items exist.
- [ ] **Step 2:** Run; expect FAIL. Implement as a horizontal `ScrollView` (12 items at most) with `showsHorizontalScrollIndicator={false}`.
- [ ] **Step 3: Wire into Home.** In `src/app/(tabs)/index.tsx`:
  - Get name groups with `useGroups('name')` (cheap shared-cache read) regardless of the current mode.
  - `const upNext = useMemo(() => buildUpNext(nameGroups, progress, Date.now(), { excludeGroupKey }), [...])`, where `excludeGroupKey` is the key of the name group containing `heroVideo` when `heroKind === 'continue'`, else `null`.
  - Render `<UpNextShelf>` inside `listHeader`, directly below the hero wrapper and above the watch-filter chips, only when `status === 'ready'` and the search query is empty. It must bleed to the screen edges the same way the hero does (cancel the list gutter on its wrapper, then pad the scroll content by `spacing.lg`).
  - `onPlay` navigates like the existing `openVideo` path but always with `groupKey: item.group.key, mode: 'name'` so next/prev and autoplay follow the show.
  - `onLongPress` is left unset in this plan (the spec's long-press actions are deferred; record that in the report).
- [ ] **Step 4:** Run the full suite and `npx tsc --noEmit`; expect PASS.
- [ ] **Step 5:** Commit: `feat(home): up next shelf`.

---

### Task 4: New-episode markers on cards and rows

**Files:**
- Modify: `src/components/media-card.tsx`, `src/components/media-row.tsx`, `src/components/group-card.tsx`, `src/components/group-row.tsx`, `src/components/episode-row.tsx`, `src/app/(tabs)/index.tsx`, `src/app/group.tsx`
- Test: `src/components/__tests__/new-badges.test.tsx`

**Interfaces:**
- Consumes: `newEpisodeIds` (Task 2).
- Produces: `MediaCard` and `MediaRow` gain `badge?: string`; `GroupCard` and `GroupRow` gain `newCount?: number`; `EpisodeRow` gains `isNew?: boolean`.

- [ ] **Step 1: Failing render tests:** `GroupCard` with `newCount={2}` shows `2 new`, with 0 or undefined shows no such text; same for `GroupRow`; `EpisodeRow` with `isNew` shows `NEW`, without it does not.
- [ ] **Step 2:** Implement. `MediaCard` draws `badge` as a small `primaryContainer` / `onPrimaryContainer` chip at the poster's top-left (the watched badge keeps its own position; when both would show, the watched badge wins and `badge` is omitted). `MediaRow` draws it inline after the overline. `GroupCard`/`GroupRow` pass `` `${newCount} new` `` when `newCount > 0`. `EpisodeRow` passes `'NEW'`.
- [ ] **Step 3: Wire.** In `index.tsx`: `const newIds = useMemo(() => newEpisodeIds(nameGroups, progress, Date.now()), [...])`; pass `newCount={item.items.filter((v) => newIds.has(v.id)).length}` to `GroupCard`/`GroupRow` (this works for folder-mode groups too, since the set is keyed by video id). Add `newIds` to the `renderItem` dependencies and to the FlashList `extraData` object. In `group.tsx`: compute the same set from `useGroups('name')` and pass `isNew={newIds.has(item.id)}` to `EpisodeRow`.
- [ ] **Step 4:** Run the full suite and `npx tsc --noEmit`; expect PASS.
- [ ] **Step 5:** Commit: `feat(library): mark new episodes in shows you watch`.

---

### Task 5: Docs and device checklist

**Files:**
- Modify: `docs/HANDOFF.md`
- Create: `docs/superpowers/plans/2026-12-14-up-next-device-checklist.md`

- [ ] **Step 1:** Add the status-table row `Up Next shelf + new-episode badges | ... (migration v15) | built (device-verify pending)` and one changelog bullet, per that file's update rule.
- [ ] **Step 2:** Write the checklist, as unchecked boxes:
  - Upgrade an existing install: no episode is marked new; the shelf lists shows in progress, newest first, without the hero's show.
  - Finish an episode, return Home: the shelf card moves to the next episode.
  - Copy a new episode file into a show you have watched, pull to refresh: `NEW` on the shelf card, `1 new` on the show's card in grid and list layouts, and a marker on the episode row; play it and all three clear.
  - Copy a file into a show you have never opened: no marker anywhere.
  - Shelf scrolls horizontally without triggering the tab swipe or pull-to-refresh; it is hidden while searching and present on the Folders tab.
  - Tapping a shelf card plays with next/prev following the show.
  - Light and dark themes: chips are legible over bright thumbnails.
- [ ] **Step 3:** Commit: `docs: record up next shelf and new-episode badges`.
