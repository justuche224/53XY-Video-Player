import type { ChapterMarks } from '@/chapters/chapter-marks';
import { formatTime } from './format-time';
import { MAX_INTRO_SEC, shouldShowSkipIntro } from './player-prefs';
import { seekTarget } from './seek';

export { MAX_INTRO_SEC };

export function isValidIntroLength(sec: number | null): boolean {
  return sec !== null && Number.isInteger(sec) && sec >= 1 && sec <= MAX_INTRO_SEC;
}

/**
 * The intro to skip in this episode. Its own chapters are exact, so they beat
 * the show's mark; a length of 0 is Skip Intro turned off, which beats both.
 */
export function resolveIntroMark(
  fileIntro: ChapterMarks['intro'],
  showStartSec: number | null,
  lengthSec: number,
): { startSec: number | null; lengthSec: number } {
  return fileIntro !== null && lengthSec > 0
    ? { startSec: fileIntro.startSec, lengthSec: fileIntro.endSec - fileIntro.startSec }
    : { startSec: showStartSec, lengthSec };
}

/** An intro mark applies to this episode only when it ends inside it. */
export function introMarkFits(durationSec: number, startSec: number | null, lengthSec: number): boolean {
  return startSec !== null
    && startSec >= 0
    && lengthSec > 0
    && durationSec > 0
    && startSec + lengthSec <= durationSec;
}

/**
 * Whether Skip Intro is offered now, and where it lands. A marked intro shows
 * only inside [start, start + length) and jumps to its end; otherwise the
 * first-five-minutes rule applies with a jump relative to the position.
 */
export function skipIntroAction(
  positionSec: number,
  durationSec: number,
  startSec: number | null,
  lengthSec: number,
  dismissed: boolean,
): { targetSec: number } | null {
  if (startSec !== null && introMarkFits(durationSec, startSec, lengthSec)) {
    const endSec = startSec + lengthSec;
    return !dismissed && positionSec >= startSec && positionSec < endSec ? { targetSec: endSec } : null;
  }
  return shouldShowSkipIntro(positionSec, durationSec, lengthSec, dismissed)
    ? { targetSec: seekTarget(positionSec, lengthSec, durationSec) }
    : null;
}

/** "Intro starts here": allowed in the first half of the video. */
export function captureIntroStartSec(positionSec: number, durationSec: number): number | null {
  return durationSec > 0 && positionSec < durationSec / 2 ? Math.round(positionSec) : null;
}

/** "Intro ends here": the length from the start mark, when it is a valid length. */
export function captureIntroLengthSec(positionSec: number, startSec: number | null): number | null {
  if (startSec === null) return null;
  const length = Math.round(positionSec - startSec);
  return isValidIntroLength(length) ? length : null;
}

export function introTimesValid(startSec: number | null, endSec: number | null): boolean {
  return startSec !== null && endSec !== null && startSec >= 0 && isValidIntroLength(endSec - startSec);
}

export function introMarkLabel(startSec: number, lengthSec: number): string {
  return lengthSec > 0
    ? `Intro ${formatTime(startSec)} – ${formatTime(startSec + lengthSec)}`
    : `Intro at ${formatTime(startSec)} · skip off`;
}

/** A marked intro's pill shows without the chrome; with the chrome up, the copy above the bottom bar is used. */
export function showRestingSkipIntro(
  action: { targetSec: number } | null,
  marked: boolean,
  controlsVisible: boolean,
): boolean {
  return action !== null && marked && !controlsVisible;
}

/** Subtitles lift to clear the bottom bar, and the resting Skip Intro pill, which sits on their resting baseline. */
export function subtitlesLifted(controlsVisible: boolean, locked: boolean, restingSkipIntro: boolean): boolean {
  return (controlsVisible || restingSkipIntro) && !locked;
}
