# Skip Intro Marks + Custom Lengths Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A show can mark where its intro starts and ends, so Skip Intro appears exactly during the intro (even with the controls hidden) and lands on its end. Any intro length can be set, not just the presets.

**Architecture:** A new `intro_start_sec` column on `show_prefs`. All rules go in a pure module, `src/player/intro.ts`. One shared `ClockFieldsDialog` handles minutes-and-seconds entry. The show sheet and Settings → Player use it. The player screen only wires `skipIntroAction` to the pill.

**Tech Stack:** Expo SDK 56, React Native, expo-sqlite, Jest (`jest-expo`) with `@testing-library/react-native`, TypeScript.

**Spec:** `docs/superpowers/specs/2027-01-01-skip-intro-marks-design.md`

## Global Constraints

- Read https://docs.expo.dev/versions/v56.0.0/ before writing Expo SDK code (`AGENTS.md`).
- Branch `feat/skip-intro-marks`. Never commit to `main`.
- Migration **16**. `LATEST_VERSION` becomes 16.
- JS only: no native module or `patches/` changes.
- Single test file: `npx jest <path>`. Full suite: `npx jest --testPathIgnorePatterns="/node_modules/|/\.claude/"` (the `=` is required). Types: `npx tsc --noEmit`. Both must be clean at the end of every task. On `main`, `up-next-shelf.test.tsx` sometimes fails when run under load; it isn't related to this work.
- Player chrome is fixed white. Its buttons use `PlayerPressableScale`, never RNGH `Pressable`.
- Intro lengths and marks are whole seconds. `MAX_INTRO_SEC = 600`. A length of 0 means off.
- Videos with no show, and shows with no mark, behave exactly as today apart from the length now being any value.
- Exact copy:
  - Show sheet chips: `Default (Ns)` · `Off` · `60` · `85` · `90` · `120` · `Custom…`. A custom show length reads as `formatTime(sec)`, e.g. `1:47`.
  - Settings chips: `Off` · `+60s` · `+85s` · `+90s` · `+120s` · `Custom…`. A custom global length reads `+1:47`.
  - Show sheet buttons: `Intro starts here`, `Intro ends here`, `Set intro times`, `Edit`, `Clear`.
  - Mark row: `Intro 2:10 – 3:35` (en dash with spaces), or `Intro at 2:10 · skip off`.
  - Dialog titles `Intro length` and `Intro times`. Field labels `Intro length`, `Starts at`, `Ends at`. Actions `Cancel` and `Set`.
  - Accessibility labels: `Clear intro mark`, `Edit intro times`, and `<field label> minutes` / `<field label> seconds` on the two boxes.

## Review Focus

1. A mark from a longer episode that runs past the end of a shorter episode (a recap or special in the same group) falls back to today's behavior. It must not show the pill with a target past the end. Pinned in Task 1.
2. Entering `1:75`, a blank pair, or a non-digit leaves Set inactive. It must not save a wrapped or NaN value. Pinned in Tasks 1 and 3.
3. `Intro ends here` tapped at or before the start mark, or more than 10 minutes after it, stays disabled. It must not save a length of 0 or less, which would silently turn the intro off. Pinned in Task 4.
4. A global custom length stored by this build and read by an older preset parser falls back to 85. That's acceptable. The case that matters is this build reading old stored presets: `0`/`60`/`85`/`90`/`120` still parse exactly. Pinned in Task 1.
5. Opening a dialog from the show sheet must not stack two native windows, and cancelling must bring the sheet back rather than closing everything. Pinned in Task 4. It also needs a device check because Jest uses the RN fallbacks.

---

### Task 1: Pure intro rules and custom global length

**Files:**
- Create: `src/player/intro.ts`
- Modify: `src/player/format-time.ts`, `src/player/player-prefs.ts`
- Test: `src/player/__tests__/intro.test.ts` (new), `src/player/__tests__/format-time.test.ts`, `src/player/__tests__/player-prefs.test.ts`

**Interfaces:**
- Produces, in `src/player/format-time.ts`:
  - `clockPartsToSec(minutes: string, seconds: string): number | null`
  - `secToClockParts(totalSec: number): { minutes: string; seconds: string }`
- Produces, in `src/player/intro.ts`:
  - `MAX_INTRO_SEC = 600`
  - `isValidIntroLength(sec: number | null): boolean`
  - `introMarkFits(durationSec: number, startSec: number | null, lengthSec: number): boolean`
  - `skipIntroAction(positionSec: number, durationSec: number, startSec: number | null, lengthSec: number, dismissed: boolean): { targetSec: number } | null`
  - `captureIntroStartSec(positionSec: number, durationSec: number): number | null`
  - `captureIntroLengthSec(positionSec: number, startSec: number | null): number | null`
  - `introTimesValid(startSec: number | null, endSec: number | null): boolean`
  - `introMarkLabel(startSec: number, lengthSec: number): string`
- `player-prefs.ts`: `SkipIntroSec` becomes `number`. `shouldShowSkipIntro` stays unchanged as the unmarked rule.

- [ ] **Step 1: Write the failing tests**

`format-time.test.ts` adds:

```ts
it.each([
  ['2', '10', 130], ['', '45', 45], ['3', '', 180], ['0', '0', 0], ['10', '05', 605],
] as const)('clockPartsToSec(%s, %s) is %s', (m, s, expected) => {
  expect(clockPartsToSec(m, s)).toBe(expected);
});
it.each([['', ''], [' ', ''], ['1', '60'], ['1', '75'], ['a', '1'], ['1', '-2'], ['1.5', '0'], ['1', '123']] as const)(
  'clockPartsToSec(%s, %s) is null', (m, s) => {
    expect(clockPartsToSec(m, s)).toBeNull();
  });
it.each([[130, '2', '10'], [45, '0', '45'], [605, '10', '05'], [0, '0', '00']] as const)(
  'secToClockParts(%s)', (sec, minutes, seconds) => {
    expect(secToClockParts(sec)).toEqual({ minutes, seconds });
  });
```

`intro.test.ts`:

```ts
describe('skipIntroAction, marked', () => {
  // start 2:10, length 85 → intro [130, 215) in a 1300s episode
  it.each([
    [129.9, null], [130, 215], [200, 215], [214.9, 215], [215, null],
  ] as const)('at %ss targets %s', (position, target) => {
    expect(skipIntroAction(position, 1300, 130, 85, false)).toEqual(target === null ? null : { targetSec: target });
  });
  it('ignores the 5-minute and 10-minute rules', () => {
    expect(skipIntroAction(420, 1300, 400, 90, false)).toEqual({ targetSec: 490 });
    expect(skipIntroAction(70, 420, 60, 30, false)).toEqual({ targetSec: 90 });
  });
  it('hides when dismissed or the length is 0', () => {
    expect(skipIntroAction(150, 1300, 130, 85, true)).toBeNull();
    expect(skipIntroAction(150, 1300, 130, 0, false)).toBeNull();
  });
  it('falls back to the unmarked rule when the mark runs past the end', () => {
    expect(introMarkFits(1300, 1250, 90)).toBe(false);
    expect(skipIntroAction(10, 1300, 1250, 90, false)).toEqual({ targetSec: 100 });
    expect(skipIntroAction(1260, 1300, 1250, 90, false)).toBeNull();
  });
  it('treats an unknown duration as not fitting', () => {
    expect(introMarkFits(0, 130, 85)).toBe(false);
  });
});

describe('skipIntroAction, unmarked', () => {
  it.each([
    [0, 600, 85, false, 85], [299.99, 600, 120, false, 419.99], [300, 600, 85, false, null],
    [0, 599.99, 85, false, null], [0, 600, 0, false, null], [0, 600, 85, true, null],
    [250, 600, 400, false, 600],
  ] as const)('at %ss of %ss with %ss, dismissed=%s → %s', (position, duration, length, dismissed, target) => {
    expect(skipIntroAction(position, duration, null, length, dismissed))
      .toEqual(target === null ? null : { targetSec: target });
  });
});

it.each([[130.4, 1300, 130], [0, 1300, 0], [649.9, 1300, 650], [650, 1300, null], [10, 0, null]] as const)(
  'captureIntroStartSec(%s, %s) is %s', (p, d, expected) => {
    expect(captureIntroStartSec(p, d)).toBe(expected);
  });
it.each([
  [215.4, 130, 85], [130, 130, null], [120, 130, null], [130.4, 130, null], [730, 130, 600], [731, 130, null], [200, null, null],
] as const)('captureIntroLengthSec(%s, %s) is %s', (p, start, expected) => {
  expect(captureIntroLengthSec(p, start)).toBe(expected);
});
it.each([[130, 215, true], [0, 600, true], [0, 601, false], [215, 130, false], [130, 130, false], [null, 215, false], [130, null, false]] as const)(
  'introTimesValid(%s, %s) is %s', (s, e, expected) => {
    expect(introTimesValid(s, e)).toBe(expected);
  });
it.each([[1, true], [600, true], [0, false], [601, false], [1.5, false], [null, false]] as const)(
  'isValidIntroLength(%s) is %s', (sec, expected) => {
    expect(isValidIntroLength(sec)).toBe(expected);
  });
it('labels marks', () => {
  expect(introMarkLabel(130, 85)).toBe('Intro 2:10 – 3:35');
  expect(introMarkLabel(130, 0)).toBe('Intro at 2:10 · skip off');
});
```

In `player-prefs.test.ts`, change the intro parse cases:
- `it.each([0, 60, 85, 90, 120, 1, 107, 600])('parses a %ss intro skip', ...)`: each parses to itself.
- The invalid list keeps `'999'`, `'-1'`, `'NaN'`, `'Infinity'`, `'5s'`, and adds `'601'` and `'1.5'`. Each gives 85 for the intro.
- In "between supported options", drop the `parseSkipIntroSec('87')` assertion and add `expect(parseSkipIntroSec('87')).toBe(87)` as its own test, `'accepts any whole-second intro length up to 600'`.

- [ ] **Step 2: Run to verify failure**

Run: `npx jest src/player/__tests__/intro.test.ts src/player/__tests__/format-time.test.ts src/player/__tests__/player-prefs.test.ts`
Expected: FAIL. `intro.ts` doesn't exist, `clockPartsToSec` isn't exported, and `parseSkipIntroSec('87')` returns 85.

- [ ] **Step 3: Implement**

- `clockPartsToSec`: trim both parts. Both empty → null. Each part must match `/^\d*$/` and the seconds part must be at most 2 digits and ≤ 59; an empty part counts as 0.
- `secToClockParts`: whole minutes, with seconds padded to 2 digits.
- `introMarkFits`: `startSec !== null && startSec >= 0 && lengthSec > 0 && durationSec > 0 && startSec + lengthSec <= durationSec`.
- `skipIntroAction`:
  - Marked (fits): show when `!dismissed && start <= position < start + length`, with target `start + length`.
  - Otherwise: use `shouldShowSkipIntro(...)`, with target `seekTarget(position, length, duration)` from `src/player/seek.ts`.
- `captureIntroStartSec`: `durationSec > 0 && positionSec < durationSec / 2 ? Math.round(positionSec) : null`.
- `captureIntroLengthSec`: `startSec === null ? null : Math.round(positionSec - startSec)` when that value passes `isValidIntroLength`, otherwise null.
- `introTimesValid`: both non-null, `startSec >= 0`, and `isValidIntroLength(endSec - startSec)`.
- `introMarkLabel`: uses `formatTime`.
- `parseSkipIntroSec`: the value must match `/^\d+$/` with `Number(value) <= MAX_INTRO_SEC`; otherwise the default. Import `MAX_INTRO_SEC` from `./intro`. If that creates a cycle, because `intro.ts` imports `shouldShowSkipIntro`, define `MAX_INTRO_SEC` in `player-prefs.ts` and re-export it from `intro.ts`.

- [ ] **Step 4: Run to verify pass**

Run the Step 2 command, then `npx tsc --noEmit`. Expected: all pass, no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/player/intro.ts src/player/format-time.ts src/player/player-prefs.ts src/player/__tests__/intro.test.ts src/player/__tests__/format-time.test.ts src/player/__tests__/player-prefs.test.ts
git commit -m "feat(player): pure rules for marked intros and custom intro lengths"
```

---

### Task 2: Store the intro start per show (migration v16)

**Files:**
- Modify: `src/db/schema.ts`, `src/db/show-prefs-repo.ts`
- Test: `src/db/__tests__/schema.test.ts`, `src/db/__tests__/show-prefs-repo.test.ts`

**Interfaces:**
- Produces: `ShowPrefs.introStartSec: number | null` (`null` = no mark). `EMPTY_SHOW_PREFS.introStartSec = null`. `ShowPrefsPatch` gains it automatically. `patchShowPrefs` writes the `intro_start_sec` column.

- [ ] **Step 1: Write the failing tests**

- `schema.test.ts`:
  - Remove `expect(LATEST_VERSION).toBe(15)` from the migration 15 test.
  - Add `'migration 16 adds intro_start_sec to show_prefs'`, asserting `LATEST_VERSION === 16` and that `up` contains `ALTER TABLE show_prefs ADD COLUMN intro_start_sec INTEGER`.
- `show-prefs-repo.test.ts`:
  - Add `intro_start_sec: null` to `emptyRow` and `introStartSec: null` to the `EMPTY_SHOW_PREFS` expectation.
  - New `'maps a stored intro start'`: row `{ ...emptyRow, intro_start_sec: 130 }` → `introStartSec === 130`, and the SELECT mentions `intro_start_sec`.
  - New `'upserts an intro start and length together'`: `patchShowPrefs(db, showKey, { introStartSec: 130, introSec: 85 }, 5)`. The SQL matches `/\(show_key, intro_sec, intro_start_sec, updated_at\)/` and the params equal `[showKey, 85, 130, 5]`.
  - New `'clears an intro start with null'`: `{ introStartSec: null }` gives params `[showKey, null, 5]`.

- [ ] **Step 2: Run to verify failure**

Run: `npx jest src/db/__tests__/schema.test.ts src/db/__tests__/show-prefs-repo.test.ts`
Expected: FAIL, because there's no migration 16 and no `introStartSec`.

- [ ] **Step 3: Implement**

- Append migration `{ version: 16, up: 'ALTER TABLE show_prefs ADD COLUMN intro_start_sec INTEGER;' }` and set `LATEST_VERSION = 16`.
- In the repo, add the field to the interface, `EMPTY_SHOW_PREFS`, the row type, the SELECT and the mapping.
- In `patchShowPrefs`, add `if (patch.introStartSec !== undefined) addColumns({ intro_start_sec: patch.introStartSec })` directly after the `introSec` line.

- [ ] **Step 4: Run to verify pass**

Run the Step 2 command, the full suite and `npx tsc --noEmit`. Other tests that spread `EMPTY_SHOW_PREFS` pick the field up unchanged. Expected: all green.

- [ ] **Step 5: Commit**

```bash
git add src/db/schema.ts src/db/show-prefs-repo.ts src/db/__tests__/schema.test.ts src/db/__tests__/show-prefs-repo.test.ts
git commit -m "feat(db): remember where a show's intro starts (migration 16)"
```

---

### Task 3: Minutes-and-seconds dialog and a Custom… intro length in Settings

**Files:**
- Create: `src/components/clock-fields-dialog.tsx`
- Create: `src/components/settings/setting-chips.tsx`. Move `PlayerSettingChips` out of `player-settings-content.tsx` and rename it `SettingChips`.
- Create: `src/components/settings/skip-intro-setting.tsx`
- Modify: `src/components/settings/player-settings-content.tsx`
- Test: `src/components/__tests__/clock-fields-dialog.test.tsx`, `src/components/__tests__/skip-intro-setting.test.tsx`

**Interfaces:**
- Consumes: `clockPartsToSec` and `secToClockParts` (Task 1), `isValidIntroLength` and `SKIP_INTRO_OPTIONS`, `formatTime`.
- Produces:
  - `ClockFieldsDialog(props: { visible: boolean; title: string; fields: { label: string; initialSec: number | null }[]; isValid: (values: (number | null)[]) => boolean; onCancel: () => void; onConfirm: (values: number[]) => void }): JSX.Element | null`.
  - `SettingChips<T extends string | number>`: the same props as today's `PlayerSettingChips`, with `selected: T | null` and an optional `custom?: { label: string; selected: boolean; onPress: () => void }` rendered as the last segment in the same style.
  - `SkipIntroSetting(props: { value: number; onChange: (sec: number) => void })`.

- [ ] **Step 1: Write the failing tests**

Mock the theme as `show-sheet.test.tsx` does, and mock `@/components/pressable-scale` with RN `Pressable`. `ExpressiveDialog` falls back to RN `Modal` in Jest.

`clock-fields-dialog.test.tsx`:
- `'prefills each field and confirms edited values'`:
  - Fields `Starts at` (130) and `Ends at` (215).
  - The inputs labelled `Starts at minutes` / `Starts at seconds` / `Ends at minutes` / `Ends at seconds` show `2` / `10` / `3` / `35`.
  - Change `Ends at minutes` to `4` and press `Set`. `onConfirm` is called with `[130, 275]`.
- `'passes null for an unparseable field and keeps Set inactive'`:
  - `isValid = jest.fn(values => values.every(v => v !== null))`.
  - Type `75` into `Starts at seconds`. `isValid` was last called with `[null, 215]`.
  - Pressing `Set` doesn't call `onConfirm`.
- `'cancels'`: pressing `Cancel` calls `onCancel`.
- `'renders nothing when not visible'`.

`skip-intro-setting.test.tsx`:
- `'shows presets and Custom…, and saves a preset'`:
  - Buttons `Off`, `+60s`, `+85s`, `+90s`, `+120s` and `Custom…` exist.
  - Pressing `+90s` calls `onChange(90)`.
- `'shows a custom value on the last chip, selected'`:
  - With `value={107}`, a button named `+1:47` has `accessibilityState.selected === true`.
  - No preset is selected.
- `'sets a custom length through the dialog'`:
  - Press `Custom…`. `Intro length` is on screen.
  - Type `1` / `47` into `Intro length minutes` / `Intro length seconds` and press `Set`. `onChange(107)` is called and the dialog closes.
- `'refuses 0:00 and 10:01'`: `Set` doesn't call `onChange`.

- [ ] **Step 2: Run to verify failure**

Run: `npx jest src/components/__tests__/clock-fields-dialog.test.tsx src/components/__tests__/skip-intro-setting.test.tsx`
Expected: FAIL, because the modules don't exist.

- [ ] **Step 3: Implement**

- **`ClockFieldsDialog`** is built on `ExpressiveDialog` with `avoidKeyboard`.
  - Each field has a label, then `[minutes] : [seconds]`. Both boxes are `TextInput`s with `keyboardType="number-pad"`, and the seconds box has `maxLength={2}`. Style them like `CustomLengthDialog`'s input.
  - State is re-seeded from `initialSec` via `secToClockParts` each time `visible` turns true; an empty string when `initialSec` is null.
  - The values are `fields.map((_, i) => clockPartsToSec(minutes[i], seconds[i]))`.
  - `Set` is a `PillButton`, dimmed to 0.4 opacity when `!isValid(values)`, and its press is ignored then (the same pattern as `CustomLengthDialog`). `Cancel` is a plain pressable.
- **`SettingChips`** is a move and rename, plus the `custom` segment. The last-segment rounding applies to `custom` when it's present.
- **`SkipIntroSetting`** renders `SettingChips` labelled `Skip intro`:
  - `options={SKIP_INTRO_OPTIONS}`, with `Off` for 0 and `+${sec}s` for the rest.
  - `selected={SKIP_INTRO_OPTIONS.includes(value) ? value : null}`. Cast to `readonly number[]` for `includes`.
  - `custom = { label: isCustom ? `+${formatTime(value)}` : 'Custom…', selected: isCustom, onPress: open }`.
  - The `Intro length` dialog uses `isValid: ([v]) => isValidIntroLength(v)` and `onConfirm: ([v]) => { onChange(v); close(); }`.
- **`player-settings-content.tsx`** uses `SettingChips` for the two other chip rows and `<SkipIntroSetting value={skipIntroSec} onChange={setSkipIntroSec} />` in place of the old intro chips. Remove the now-unused `SKIP_INTRO_OPTIONS` import.

- [ ] **Step 4: Run to verify pass**

Run the Step 2 command, the full suite and `npx tsc --noEmit`. Expected: green.

- [ ] **Step 5: Commit**

```bash
git add src/components/clock-fields-dialog.tsx src/components/settings/setting-chips.tsx src/components/settings/skip-intro-setting.tsx src/components/settings/player-settings-content.tsx src/components/__tests__/clock-fields-dialog.test.tsx src/components/__tests__/skip-intro-setting.test.tsx
git commit -m "feat(settings): set any skip-intro length"
```

---

### Task 4: Intro section of the show sheet

**Files:**
- Modify: `src/components/player/show-sheet.tsx`
- Test: `src/components/player/__tests__/show-sheet.test.tsx`

**Interfaces:**
- Consumes:
  - `ClockFieldsDialog` (Task 3).
  - `captureIntroStartSec`, `captureIntroLengthSec`, `introTimesValid`, `isValidIntroLength` and `introMarkLabel` (Task 1).
  - `ShowPrefs.introStartSec` (Task 2).
  - `resolveIntroSec` from `src/player/show-prefs.ts`.
- `ShowSheetProps` is unchanged. Both call sites (`src/app/player.tsx`, `src/app/group.tsx`) need no change.

- [ ] **Step 1: Write the failing tests**

Update the existing first test: the chip list becomes `['Default (85s)', 'Off', '60', '85', '90', '120', 'Custom…']`. Add:

- `'sets a custom show length, and the dialog replaces the sheet until closed'`:
  - Press `Custom…`. `Intro length` is on screen and `Example Show` isn't.
  - Press `Cancel`. `Example Show` is back and `onPatch` wasn't called.
  - Press `Custom…` again, type `1` / `47` and press `Set`. `onPatch` is called with `{ introSec: 107 }`.
- `'shows a custom show length on its chip'`:
  - With `prefs.introSec = 107`, a button `1:47` is selected.
  - Pressing it opens `Intro length` with its boxes prefilled `1` / `47`.
- `'marks the intro start in the first half only'`:
  - With `capture {130.4, 1300}`, `Intro starts here` is enabled and pressing it calls `onPatch({ introStartSec: 130 })`.
  - Re-render with `capture {700, 1300}`: it's disabled.
  - With no `capture`, it isn't rendered.
- `'marks the intro end from the start mark'`:
  - With `prefs.introStartSec = 130` and `capture {215.4, 1300}`, pressing `Intro ends here` calls `onPatch({ introSec: 85 })`.
  - With `capture {130, 1300}`: it's disabled.
  - With `introStartSec: null`: it's disabled.
- `'shows, edits and clears the mark'`:
  - With `prefs {introStartSec: 130, introSec: null}` and `globalIntroSec` 85, the text `Intro 2:10 – 3:35` is shown.
  - Pressing `Edit intro times` opens `Intro times` with `Starts at` `2`/`10` and `Ends at` `3`/`35`.
  - Change `Ends at minutes` to `4` and press `Set`. `onPatch` is called with `{ introStartSec: 130, introSec: 145 }`.
  - Pressing `Clear intro mark` calls `onPatch({ introStartSec: null })`.
- `'labels a mark whose skip is off'`: with `introSec: 0`, the text is `Intro at 2:10 · skip off`.
- `'sets intro times without a video (group screen)'`:
  - No `capture` and no start.
  - Press `Set intro times`, enter `2`/`10` and `3`/`35`, and press `Set`. `onPatch` is called with `{ introStartSec: 130, introSec: 85 }`.
  - With end ≤ start, `Set` does nothing.

Also add `TextInput` handling: if the theme mock lacks `outline` or `onSurfaceVariant`, the component must still render. Add those keys to the mock.

- [ ] **Step 2: Run to verify failure**

Run: `npx jest src/components/player/__tests__/show-sheet.test.tsx`
Expected: the new tests FAIL.

- [ ] **Step 3: Implement**

- Local state `dialog: 'length' | 'times' | null`.
- When `dialog !== null`, render only the `ClockFieldsDialog` (`visible`) and pass `visible={false}` to `ExpressiveSheet`. `ExpressiveSheet` returns `null` when hidden, so two native windows are never stacked. Both `onCancel` and a successful `onConfirm` set `dialog` back to null, which returns to the sheet.
- The length chips are today's row plus a `Custom…` chip.
  - A custom value is `prefs.introSec !== null && !SKIP_INTRO_OPTIONS.includes(prefs.introSec)`. It renders `formatTime(prefs.introSec)`, is selected, and opens `'length'`.
  - The length dialog's `initialSec` is the custom value, or null.
- The capture buttons are rendered only when `capture` is set, in the existing `PressableScale` action style, above `Credits start here`.
  - `Intro starts here` uses `captureIntroStartSec(capture.positionSec, capture.durationSec)`.
  - `Intro ends here` uses `captureIntroLengthSec(capture.positionSec, prefs.introStartSec)`.
  - Each is disabled when its value is null.
- The mark row appears when `prefs.introStartSec !== null`. It shows `introMarkLabel(start, resolveIntroSec(globalIntroSec, prefs))`, plus `Edit` (label `Edit intro times`) and `Clear` (label `Clear intro mark`, which patches `{ introStartSec: null }`).
- Without a start, show a `Set intro times` action.
- The times dialog's fields are `Starts at` (initial `start`) and `Ends at` (initial `start + resolved length`, or null when there's no start). Use `isValid: ([s, e]) => introTimesValid(s, e)` and `onConfirm: ([s, e]) => onPatch({ introStartSec: s, introSec: e - s })`.

- [ ] **Step 4: Run to verify pass**

Run the Step 2 command, the full suite and `npx tsc --noEmit`. Expected: green.

- [ ] **Step 5: Commit**

```bash
git add src/components/player/show-sheet.tsx src/components/player/__tests__/show-sheet.test.tsx
git commit -m "feat(player): mark a show's intro in the show sheet"
```

---

### Task 5: Player shows the marked pill at the intro; docs

**Files:**
- Create: `src/components/player/skip-intro-pill.tsx`
- Modify: `src/app/player.tsx`, `docs/HANDOFF.md` (§7 changelog and the §2 status row, if one exists for show memory)
- Create: `docs/superpowers/plans/2027-01-01-skip-intro-marks-device-checklist.md`

**Interfaces:**
- Consumes: `skipIntroAction` and `introMarkFits` (Task 1), `showPrefs.prefs.introStartSec` (Task 2).
- Produces: `SkipIntroPill(props: { onPress: () => void; style?: StyleProp<ViewStyle> }): JSX.Element`. This moves today's pill markup and its `skipIntroPill`/`skipIntroText` styles out of `player.tsx`, with the `ON_ARTWORK.tonal` background and the `Skip Intro` label unchanged.

There is no unit test for `player.tsx`. The rules are covered in Task 1, and this task is checked with `tsc` and on a device.

- [ ] **Step 1: Extract `SkipIntroPill`**

Move the markup and styles, then replace the existing inline pill with `<SkipIntroPill onPress={handleSkipIntro} style={{ marginRight: spacing.md, marginBottom: spacing.sm }} />`, keeping its position. Run `npx tsc --noEmit`, which should be clean.

- [ ] **Step 2: Wire the rules**

- In `player.tsx`:
  - `const introStartSec = showPrefs.prefs.introStartSec;`
  - `const introAction = skipIntroAction(positionSec, durationSec, introStartSec, introSec, skipIntroDismissed);`
  - `const introMarked = introMarkFits(durationSec, introStartSec, introSec);`
- The inner pill (inside `ControlsOverlay`) renders when `introAction !== null`.
- A second `SkipIntroPill` renders when `introMarked && introAction !== null && !controlsVisible`. Put it inside `PlayerGestures`, as the sibling directly after `ControlsOverlay`, in a `pointerEvents="box-none"` absolute wrapper at the bottom-right. Use `right: spacing.md + insets.right` and `bottom: spacing.xl + insets.bottom`, with insets from `useSafeAreaInsets`. This branch only exists while unlocked and out of PiP, so the pill is hidden in both cases.
- `handleSkipIntro` recomputes the action from `lastPositionSecRef` / `lastDurationSecRef` and `showPrefs.prefs.introStartSec`, returns if it's null, then calls `handleUserSeek(action.targetSec)` and `setSkipIntroDismissed(true)`.
- Remove the now-unused `shouldShowSkipIntro` import.

- [ ] **Step 3: Verify**

Run `npx tsc --noEmit`, `npx expo lint`, and the full suite. Expected: clean, with no new lint warnings in touched files.

- [ ] **Step 4: Docs**

- Add a device checklist with these items:
  - Mark an intro on a cold-open show with both capture buttons. On the next episode, the pill appears at the start mark without touching the screen, and tapping it lands on the end mark.
  - Tapping the screen during the intro moves the pill above the bottom bar, and it still works.
  - Without a tap, the pill disappears at the end mark. Seeking back into the intro brings it back. After a skip it stays gone.
  - Lock during the intro hides the pill. So does PiP.
  - The group screen's `Set intro times` saves a mark that the player then uses.
  - A shorter episode where the mark runs past the end shows today's first-5-minutes behavior.
  - Settings `Custom…` with `1:47`: an unmarked show skips 107 s, and the Default chip reads `Default (107s)`.
  - Opening a dialog from the show sheet on Android: no stacked sheets. Back or Cancel returns to the sheet.
  - Gesture sweep near the bottom-right pill: double-tap right zone, long-press boost, drag-scrub.
- Add one HANDOFF §7 bullet in the existing style, marked **not yet device-verified**, linking the spec, the plan and the checklist.

- [ ] **Step 5: Commit**

```bash
git add src/components/player/skip-intro-pill.tsx src/app/player.tsx docs/HANDOFF.md docs/superpowers/plans/2027-01-01-skip-intro-marks-device-checklist.md
git commit -m "feat(player): show Skip Intro exactly during a marked intro"
```
