import type { TrackMemory } from '@/db/show-prefs-repo';
import { matchTrack } from '@/player/show-prefs';

export const REPLAY_BACK_SEC = 10;
export const REPLAY_TAIL_SEC = 1;

export type ReplaySource =
  | { kind: 'embedded'; trackId: string }
  | { kind: 'external'; uri: string };

export type ReplayState =
  | { kind: 'idle' }
  | { kind: 'active'; untilSec: number; source: ReplaySource };

export const REPLAY_IDLE: ReplayState = { kind: 'idle' };

export interface ReplayTrack {
  id: string;
  language: string | null;
  name: string | null;
}

function languagePrefix(language: string | null): string | null {
  return language && language.length >= 2 ? language.slice(0, 2).toLowerCase() : null;
}

export function pickReplaySource(input: {
  tracks: ReplayTrack[];
  showSubtitle: TrackMemory | 'off' | null;
  deviceLanguage: string;
  sidecarUri: string | null;
}): ReplaySource | null {
  const { tracks, showSubtitle, deviceLanguage, sidecarUri } = input;

  if (showSubtitle !== null && showSubtitle !== 'off') {
    const match = matchTrack(tracks, showSubtitle);
    if (match) return { kind: 'embedded', trackId: match.id };
  }

  const device = languagePrefix(deviceLanguage);
  if (device !== null) {
    const local = tracks.find((track) => languagePrefix(track.language) === device);
    if (local) return { kind: 'embedded', trackId: local.id };
  }

  if (tracks.length > 0) return { kind: 'embedded', trackId: tracks[0].id };
  if (sidecarUri !== null) return { kind: 'external', uri: sidecarUri };
  return null;
}

export interface ReplayPress {
  state: ReplayState;
  seekToSec: number;
  enable: ReplaySource | null;
  toast: 'on' | 'none-available' | null;
}

export function pressReplay(
  state: ReplayState,
  input: { positionSec: number; subtitlesShowing: boolean; source: ReplaySource | null },
): ReplayPress {
  const { positionSec, subtitlesShowing, source } = input;
  const seekToSec = Math.max(0, positionSec - REPLAY_BACK_SEC);

  if (state.kind === 'active' || subtitlesShowing) {
    return { state, seekToSec, enable: null, toast: null };
  }
  if (source === null) {
    return { state, seekToSec, enable: null, toast: 'none-available' };
  }
  return {
    state: { kind: 'active', untilSec: positionSec + REPLAY_TAIL_SEC, source },
    seekToSec,
    enable: source,
    toast: 'on',
  };
}

export function tickReplay(
  state: ReplayState,
  positionSec: number,
): { state: ReplayState; disable: ReplaySource | null } {
  if (state.kind === 'active' && positionSec >= state.untilSec) {
    return { state: REPLAY_IDLE, disable: state.source };
  }
  return { state, disable: null };
}

export function endReplay(
  state: ReplayState,
  reason: 'user-subtitle' | 'seek' | 'video-change',
): { state: ReplayState; disable: ReplaySource | null } {
  if (state.kind === 'idle') return { state, disable: null };
  return { state: REPLAY_IDLE, disable: reason === 'user-subtitle' ? null : state.source };
}
