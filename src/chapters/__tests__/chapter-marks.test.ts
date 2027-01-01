import { chapterMarks, chapterNote } from '../chapter-marks';
import type { Chapter } from '../mkv-chapters';

const MIN = 60;

/** Chapters from [start, name] pairs; each one runs to the next. */
function list(...items: [number, string][]): Chapter[] {
  return items.map(([startSec, name]) => ({ startSec, endSec: null, name }));
}
const introOf = (chapters: Chapter[], durationSec = 45 * MIN) => chapterMarks(chapters, durationSec).intro;
const creditsOf = (chapters: Chapter[], durationSec = 45 * MIN) => chapterMarks(chapters, durationSec).creditsStartSec;

describe('intro', () => {
  it('runs to the end of the chapter, or to the next one', () => {
    expect(introOf(list([0, 'Recap'], [62, 'Intro'], [92, 'Scene 1']))).toEqual({ startSec: 62, endSec: 92 });
    expect(introOf([
      { startSec: 62, endSec: 90, name: 'Intro' },
      { startSec: 92, endSec: null, name: 'Scene 1' },
    ])).toEqual({ startSec: 62, endSec: 90 });
  });

  it.each([
    'Intro', 'INTRO', 'Opening', 'OP', 'OP 2', 'Main Titles', 'Main Title', 'Opening Credits',
    'Title Sequence', 'Theme Song', '02 - Intro', 'Chapter 2: Intro', '2. Main Titles',
  ])('knows %s', (name) => {
    expect(introOf(list([0, 'Scene 1'], [60, name], [90, 'Scene 2']))).not.toBeNull();
  });

  it.each([
    'Introduction', 'Opening Scene', 'Introducing Sam', 'The Opening', 'Operation', 'Chapter 02', 'Scene 2',
    'Title Fight', 'Intro and Scene 1', '', '2',
  ])('leaves %s alone', (name) => {
    expect(introOf(list([0, 'Scene 1'], [60, name], [90, 'Scene 2']))).toBeNull();
  });

  // Three real files call a 22-minute chapter "Main Titles".
  it('must be 5 seconds to 3 minutes long and start in the first half', () => {
    expect(introOf(list([0, 'Main Titles'], [22 * MIN, 'Scene 2']))).toBeNull();
    expect(introOf(list([60, 'Intro'], [64, 'Scene 1']))).toBeNull();
    expect(introOf(list([60, 'Intro'], [60 + 180, 'Scene 1']))).toEqual({ startSec: 60, endSec: 240 });
    expect(introOf(list([0, 'Scene 1'], [30 * MIN, 'Intro'], [31 * MIN, 'Scene 2']))).toBeNull();
  });

  it('takes the first that fits', () => {
    expect(introOf(list([0, 'Main Titles'], [10 * MIN, 'Intro'], [10 * MIN + 30, 'Scene 2'])))
      .toEqual({ startSec: 600, endSec: 630 });
  });
});

describe('credits', () => {
  it.each(['Credits', 'End Credits', 'Closing Credits', 'End Titles', 'ED', 'Outro', '12 - Credits'])(
    'start at %s when nothing follows', (name) => {
      expect(creditsOf(list([0, 'Scene 1'], [43 * MIN, name]))).toBe(43 * MIN);
    },
  );

  it('still count with only a preview or more credits after them', () => {
    expect(creditsOf(list([0, 'Scene 1'], [42 * MIN, 'Credits'], [44 * MIN, 'Preview']))).toBe(42 * MIN);
    expect(creditsOf(list([0, 'Scene 1'], [41 * MIN, 'Preview'], [42 * MIN, 'Credits'], [44 * MIN, 'End Credits'])))
      .toBe(42 * MIN);
  });

  it('do not count when a scene follows', () => {
    expect(creditsOf(list([0, 'Scene 1'], [42 * MIN, 'Credits'], [44 * MIN, 'Post-Credits Scene']))).toBeNull();
    expect(creditsOf(list([0, 'Scene 1'], [42 * MIN, 'Credits'], [44 * MIN, 'Chapter 12']))).toBeNull();
  });

  it('use the last ones when a scene sits between two', () => {
    expect(creditsOf(list([0, 'Scene 1'], [40 * MIN, 'Credits'], [42 * MIN, 'Scene 9'], [44 * MIN, 'End Credits'])))
      .toBe(44 * MIN);
  });

  it('must start in the second half', () => {
    expect(creditsOf(list([0, 'Scene 1'], [5 * MIN, 'Credits']))).toBeNull();
  });

  // "Ending" can just as well be the last scene.
  it.each(['Ending', 'The End', 'Opening Credits', 'Chapter 12', 'Credit Where Due'])('are not %s', (name) => {
    expect(creditsOf(list([0, 'Scene 1'], [43 * MIN, name]))).toBeNull();
  });

  it('ignore an empty last chapter at the very end', () => {
    expect(creditsOf(list([0, 'Scene 1'], [43 * MIN, 'Credits'], [45 * MIN, 'Chapter 13']))).toBe(43 * MIN);
  });
});

it('marks nothing until the length is known', () => {
  const chapters = list([0, 'Scene 1'], [60, 'Intro'], [90, 'Scene 2'], [43 * MIN, 'Credits']);
  expect(chapterMarks(chapters, 0)).toEqual({ intro: null, creditsStartSec: null });
  expect(chapterMarks([], 45 * MIN)).toEqual({ intro: null, creditsStartSec: null });
});

describe('the note on the show sheet', () => {
  const intro = { startSec: 62, endSec: 92 };

  it.each([
    [{ intro, creditsStartSec: 2530 }, 'This episode has its own times: intro 1:02 – 1:32, credits from 42:10. They are used instead of the ones below.'],
    [{ intro, creditsStartSec: null }, 'This episode has its own times: intro 1:02 – 1:32. They are used instead of the ones below.'],
    [{ intro: null, creditsStartSec: 2530 }, 'This episode has its own times: credits from 42:10. They are used instead of the ones below.'],
    [{ intro: null, creditsStartSec: null }, null],
  ])('%#', (marks, note) => {
    expect(chapterNote(marks, true)).toBe(note);
  });

  it('leaves the intro out while Skip Intro is off', () => {
    expect(chapterNote({ intro, creditsStartSec: null }, false)).toBeNull();
    expect(chapterNote({ intro, creditsStartSec: 2530 }, false)).toContain('times: credits from 42:10.');
  });
});
