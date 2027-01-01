import { formatTime } from '@/player/format-time';
import type { Chapter } from './mkv-chapters';

/** What a video's own chapters say can be skipped. */
export interface ChapterMarks {
  intro: { startSec: number; endSec: number } | null;
  creditsStartSec: number | null;
  /** More follows the credits, so not even the show's own mark may skip them. */
  sceneAfterCredits: boolean;
}

/** Three real files call a 22-minute chapter "Main Titles". */
const MIN_INTRO_SEC = 5;
const MAX_INTRO_SEC = 180;
/** A chapter that starts this close to the end is a full stop, not a scene. */
const EMPTY_LAST_SEC = 1;

// The whole name has to match: "Opening Scene" and "Introduction" are part of
// the story. "Ending" is left out for the same reason.
const INTRO_NAMES = new Set([
  'intro', 'opening', 'op', 'opening credits', 'opening title', 'opening titles', 'opening theme',
  'opening sequence', 'opening song', 'main title', 'main titles', 'title sequence', 'titles', 'theme',
  'theme song',
]);
const CREDITS_NAMES = new Set([
  'credits', 'end credits', 'ending credits', 'closing credits', 'end title', 'end titles', 'ed', 'outro',
]);
const PREVIEW_NAMES = new Set(['preview', 'next episode', 'next episode preview', 'next time']);

/** "Chapter 2: Main-Titles" and "02. main titles" are both "main titles". */
function plainName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[\s._:–—-]+/g, ' ')
    .trim()
    .replace(/^(chapter )?\d+ (?=\D)/, '')
    .replace(/ \d+$/, '');
}

function findIntro(chapters: Chapter[], durationSec: number): ChapterMarks['intro'] {
  for (const [index, { startSec, endSec, name }] of chapters.entries()) {
    if (!INTRO_NAMES.has(plainName(name)) || startSec >= durationSec / 2) continue;
    const nextSec = chapters[index + 1]?.startSec ?? durationSec;
    const stopSec = endSec !== null && endSec > startSec ? Math.min(endSec, nextSec) : nextSec;
    const lengthSec = stopSec - startSec;
    if (lengthSec >= MIN_INTRO_SEC && lengthSec <= MAX_INTRO_SEC) return { startSec, endSec: stopSec };
  }
  return null;
}

/**
 * Where the closing credits start, when nothing but credits and a preview of
 * the next episode follows. Anything else after them is a scene that going to
 * the next episode would skip.
 */
function findCredits(
  chapters: Chapter[],
  durationSec: number,
): Pick<ChapterMarks, 'creditsStartSec' | 'sceneAfterCredits'> {
  const areCredits = ({ name, startSec }: Chapter) =>
    CREDITS_NAMES.has(plainName(name)) && startSec >= durationSec / 2;
  let creditsStartSec: number | null = null;
  for (const chapter of [...chapters].reverse()) {
    if (chapter.startSec >= durationSec - EMPTY_LAST_SEC) continue;
    if (areCredits(chapter)) creditsStartSec = chapter.startSec;
    else if (!PREVIEW_NAMES.has(plainName(chapter.name))) break;
  }
  return { creditsStartSec, sceneAfterCredits: creditsStartSec === null && chapters.some(areCredits) };
}

/** Nothing is marked until the length is known: both marks depend on it. */
export function chapterMarks(chapters: Chapter[], durationSec: number): ChapterMarks {
  if (!(durationSec > 0)) return { intro: null, creditsStartSec: null, sceneAfterCredits: false };
  return { intro: findIntro(chapters, durationSec), ...findCredits(chapters, durationSec) };
}

/**
 * For the show sheet, whose own marks these replace while this episode plays.
 * `show` says whether the show skips its intro and has a credits mark at all.
 */
export function chapterNote(
  { intro, creditsStartSec, sceneAfterCredits }: ChapterMarks,
  show: { intro: boolean; credits: boolean },
): string | null {
  const times = [];
  if (intro !== null && show.intro) times.push(`intro ${formatTime(intro.startSec)} – ${formatTime(intro.endSec)}`);
  if (creditsStartSec !== null) times.push(`credits from ${formatTime(creditsStartSec)}`);
  const notes = [];
  if (times.length > 0) {
    notes.push(`This episode has its own times: ${times.join(', ')}. They are used instead of the ones below.`);
  }
  if (sceneAfterCredits && show.credits) {
    notes.push("There is more after this episode's credits, so the next one starts at the very end.");
  }
  return notes.length > 0 ? notes.join(' ') : null;
}
