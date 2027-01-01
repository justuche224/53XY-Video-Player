import { EMPTY_SHOW_PREFS } from '@/db/show-prefs-repo';
import {
  captureCreditsSec,
  creditsMarkSec,
  resolveCreditsSec,
  shouldNudgeCredits,
  shouldShowCreditsCard,
  type CreditsCardInput,
} from '../credits';

test.each([
  [1200, 1290, 90],
  [600, 1290, null],
  [1290, 1290, 1],
  [10, 0, null],
])('captures credits at %i seconds of %i', (position, duration, expected) => {
  expect(captureCreditsSec(position, duration)).toBe(expected);
});

test.each([
  [1290, 90, 1200],
  [1290, null, null],
  [1290, 0, null],
  [170, 90, null],
])('resolves the mark for a %i-second video with credits length %s', (duration, credits, expected) => {
  expect(creditsMarkSec(duration, credits)).toBe(expected);
});

const noChapters = { intro: null, creditsStartSec: null, sceneAfterCredits: false };

test.each([
  ['the show has one', noChapters, 90],
  ['the episode has its own', { ...noChapters, creditsStartSec: 1230 }, 60],
  ['a scene follows the credits', { ...noChapters, sceneAfterCredits: true }, null],
])('takes the credits mark when %s', (_when, file, expected) => {
  expect(resolveCreditsSec(file, 90, 1290)).toBe(expected);
});

const atMark: CreditsCardInput = {
  positionSec: 1200,
  durationSec: 1290,
  creditsSec: 90,
  hasNext: true,
  autoplayEnabled: true,
  sleepAtEndArmed: false,
  appActive: true,
  playing: true,
  sheetOpen: false,
  abLoopActive: false,
  cancelled: false,
  openedPastMark: false,
};

test('shows the credits card at the mark', () => {
  expect(shouldShowCreditsCard(atMark)).toBe(true);
});

const suppressions: Partial<CreditsCardInput>[] = [
  { positionSec: 1199 },
  { hasNext: false },
  { autoplayEnabled: false },
  { sleepAtEndArmed: true },
  { appActive: false },
  { playing: false },
  { sheetOpen: true },
  { abLoopActive: true },
  { cancelled: true },
  { openedPastMark: true },
  { creditsSec: null },
];

test.each(suppressions)('suppresses the credits card with %j', (override) => {
  expect(shouldShowCreditsCard({ ...atMark, ...override })).toBe(false);
});

test.each([
  [1170, EMPTY_SHOW_PREFS, true],
  [1100, EMPTY_SHOW_PREFS, false],
  [1170, { ...EMPTY_SHOW_PREFS, creditsSec: 90 }, false],
  [1170, { ...EMPTY_SHOW_PREFS, creditsNudges: 2 }, false],
])('checks the credits nudge at %i seconds with %j', (position, show, expected) => {
  expect(shouldNudgeCredits(position, 1290, show, noChapters)).toBe(expected);
});

// An episode that says itself how it ends is no measure for the others.
test.each([{ creditsStartSec: 1230 }, { sceneAfterCredits: true }])(
  'does not suggest a mark from an episode with %j', (file) => {
    expect(shouldNudgeCredits(1170, 1290, EMPTY_SHOW_PREFS, { ...noChapters, ...file })).toBe(false);
  },
);
