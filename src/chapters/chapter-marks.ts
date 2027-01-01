import { formatTime } from '@/player/format-time';
import type { Chapter } from './mkv-chapters';

/** What a video's own chapters say can be skipped. */
export interface ChapterMarks {
  intro: { startSec: number; endSec: number } | null;
  creditsStartSec: number | null;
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
function findCredits(chapters: Chapter[], durationSec: number): number | null {
  let creditsStartSec: number | null = null;
  for (const { startSec, name } of [...chapters].reverse()) {
    if (startSec >= durationSec - EMPTY_LAST_SEC) continue;
    const plain = plainName(name);
    if (CREDITS_NAMES.has(plain)) creditsStartSec = startSec;
    else if (!PREVIEW_NAMES.has(plain)) break;
  }
  return creditsStartSec !== null && creditsStartSec >= durationSec / 2 ? creditsStartSec : null;
}

/** Nothing is marked until the length is known: both marks depend on it. */
export function chapterMarks(chapters: Chapter[], durationSec: number): ChapterMarks {
  if (!(durationSec > 0)) return { intro: null, creditsStartSec: null };
  return { intro: findIntro(chapters, durationSec), creditsStartSec: findCredits(chapters, durationSec) };
}

/** For the show sheet, whose own marks these replace while this episode plays. */
export function chapterNote({ intro, creditsStartSec }: ChapterMarks, introOn: boolean): string | null {
  const times = [];
  if (intro !== null && introOn) times.push(`intro ${formatTime(intro.startSec)} – ${formatTime(intro.endSec)}`);
  if (creditsStartSec !== null) times.push(`credits from ${formatTime(creditsStartSec)}`);
  return times.length > 0
    ? `This episode has its own times: ${times.join(', ')}. They are used instead of the ones below.`
    : null;
}
