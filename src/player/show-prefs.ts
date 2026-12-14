import { EMBEDDED_SUBTITLE_OFF } from '@/db/progress-repo';
import type { ShowPrefs, TrackMemory } from '@/db/show-prefs-repo';
import type { Group } from '@/library/types';

export interface TrackLike {
  id?: string;
  language?: string | null;
  name?: string | null;
}

export function resolveShowKey(videoId: string, nameGroups: Group[]): string | null {
  return nameGroups.find(
    (group) => group.kind === 'name' && group.count >= 2 && group.items.some((video) => video.id === videoId),
  )?.key ?? null;
}

export function toTrackMemory(track: TrackLike, index: number): TrackMemory {
  return { language: track.language || null, name: track.name || null, index };
}

export function matchTrack<T extends TrackLike>(tracks: T[], memory: TrackMemory): T | null {
  const { language, name, index } = memory;
  if (language !== null && name !== null) {
    const exact = tracks.find((track) => track.language === language && track.name === name);
    if (exact) return exact;
  }
  if (language !== null) return tracks.find((track) => track.language === language) ?? null;
  if (name !== null) return tracks.find((track) => track.name === name) ?? null;
  return index === null ? null : tracks[index] ?? null;
}

export function resolveIntroSec(globalSec: number, show: ShowPrefs): number {
  return show.introSec ?? globalSec;
}

export function resolveRate(show: ShowPrefs, sessionRate: number, rememberSpeed: boolean): number {
  return rememberSpeed ? show.rate ?? sessionRate : sessionRate;
}

export function resolveDisplayMode(videoMode: string | null, show: ShowPrefs): string | null {
  return videoMode ?? show.displayMode;
}

export type SubtitleDecision =
  | { kind: 'off' }
  | { kind: 'track'; id: string }
  | { kind: 'default' };

export function decideEmbeddedSubtitle<T extends TrackLike>(
  tracks: T[],
  videoChoice: { id: string | null; userSet: boolean },
  show: ShowPrefs,
  hasExternalFile: boolean = false,
): SubtitleDecision {
  if (hasExternalFile) return { kind: 'off' };

  const { id, userSet } = videoChoice;
  const videoDecision: SubtitleDecision = id === EMBEDDED_SUBTITLE_OFF
    ? { kind: 'off' }
    : id !== null && tracks.some((track) => track.id === id)
      ? { kind: 'track', id }
      : { kind: 'default' };

  if (userSet && videoDecision.kind !== 'default') return videoDecision;

  if (show.subtitle === 'off') return { kind: 'off' };
  if (show.subtitle !== null) {
    const match = matchTrack(tracks, show.subtitle);
    if (match?.id !== undefined) return { kind: 'track', id: match.id };
  }
  return videoDecision;
}

export function appliedSummary(
  showTitle: string,
  applied: { rate: number | null; audioLabel: string | null; subtitle: 'off' | string | null },
): string | null {
  const { rate, audioLabel, subtitle } = applied;
  const parts = [showTitle];
  if (rate !== null && rate !== 1) parts.push(`${rate}×`);
  if (audioLabel !== null) parts.push(`${audioLabel} audio`);
  if (subtitle !== null) parts.push(subtitle === 'off' ? 'subtitles off' : `${subtitle} subtitles`);
  return parts.length > 1 ? parts.join(' · ') : null;
}
