import {
  captureIntroLengthSec,
  captureIntroStartSec,
  introMarkFits,
  introMarkLabel,
  introTimesValid,
  isValidIntroLength,
  resolveIntroMark,
  showRestingSkipIntro,
  skipIntroAction,
  subtitlesLifted,
} from '../intro';

describe('skipIntroAction, marked', () => {
  // start 2:10, length 85 → intro [130, 215) in a 1300s episode
  it.each([
    [129.9, null], [130, 215], [200, 215], [214.9, 215], [215, null],
  ] as const)('at %ss targets %s', (position, target) => {
    expect(skipIntroAction(position, 1300, 130, 85, false))
      .toEqual(target === null ? null : { targetSec: target });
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

describe('resolveIntroMark', () => {
  const chapter = { startSec: 62, endSec: 92 };

  it("uses the file's own intro over the show's mark", () => {
    expect(resolveIntroMark(chapter, 130, 85)).toEqual({ startSec: 62, lengthSec: 30 });
    expect(resolveIntroMark(chapter, null, 85)).toEqual({ startSec: 62, lengthSec: 30 });
  });

  it('keeps Off off', () => {
    const { startSec, lengthSec } = resolveIntroMark(chapter, 130, 0);
    expect(skipIntroAction(70, 1300, startSec, lengthSec, false)).toBeNull();
  });

  it("uses the show's mark when the file has none", () => {
    expect(resolveIntroMark(null, 130, 85)).toEqual({ startSec: 130, lengthSec: 85 });
    expect(resolveIntroMark(null, null, 85)).toEqual({ startSec: null, lengthSec: 85 });
  });
});

describe('skipIntroAction, unmarked', () => {
  it.each([
    [0, 600, 85, false, 85],
    [299.99, 600, 120, false, 419.99],
    [300, 600, 85, false, null],
    [0, 599.99, 85, false, null],
    [0, 600, 0, false, null],
    [0, 600, 85, true, null],
    [250, 600, 400, false, 600],
  ] as const)('at %ss of %ss with %ss, dismissed=%s → %s', (position, duration, length, dismissed, target) => {
    expect(skipIntroAction(position, duration, null, length, dismissed))
      .toEqual(target === null ? null : { targetSec: target });
  });
});

it.each([[130.4, 1300, 130], [0, 1300, 0], [649.9, 1300, 650], [650, 1300, null], [10, 0, null]] as const)(
  'captureIntroStartSec(%s, %s) is %s',
  (position, duration, expected) => {
    expect(captureIntroStartSec(position, duration)).toBe(expected);
  },
);

it.each([
  [215.4, 130, 85], [130, 130, null], [120, 130, null], [130.4, 130, null],
  [730, 130, 600], [731, 130, null], [200, null, null],
] as const)('captureIntroLengthSec(%s, %s) is %s', (position, start, expected) => {
  expect(captureIntroLengthSec(position, start)).toBe(expected);
});

it.each([
  [130, 215, true], [0, 600, true], [0, 601, false], [215, 130, false],
  [130, 130, false], [null, 215, false], [130, null, false],
] as const)('introTimesValid(%s, %s) is %s', (start, end, expected) => {
  expect(introTimesValid(start, end)).toBe(expected);
});

it.each([[1, true], [600, true], [0, false], [601, false], [1.5, false], [null, false]] as const)(
  'isValidIntroLength(%s) is %s',
  (sec, expected) => {
    expect(isValidIntroLength(sec)).toBe(expected);
  },
);

it('labels marks', () => {
  expect(introMarkLabel(130, 85)).toBe('Intro 2:10 – 3:35');
  expect(introMarkLabel(130, 0)).toBe('Intro at 2:10 · skip off');
});

describe('resting pill and subtitle lift', () => {
  it.each([
    [{ targetSec: 215 }, true, false, true],
    [{ targetSec: 215 }, true, true, false],
    [{ targetSec: 215 }, false, false, false],
    [null, true, false, false],
  ] as const)('showRestingSkipIntro(%o, marked=%s, controls=%s) is %s', (action, marked, controls, expected) => {
    expect(showRestingSkipIntro(action, marked, controls)).toBe(expected);
  });

  it.each([
    [true, false, false, true],
    [false, false, true, true],
    [false, false, false, false],
    [true, true, false, false],
    [false, true, true, false],
  ] as const)('subtitlesLifted(controls=%s, locked=%s, restingPill=%s) is %s', (controls, locked, resting, expected) => {
    expect(subtitlesLifted(controls, locked, resting)).toBe(expected);
  });
});
