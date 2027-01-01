import type { TrackMemory } from '@/db/show-prefs-repo';
import { matchTrack } from './show-prefs';

export interface AudioTrackInfo {
  id?: string;
  label: string;
  language: string;
  name?: string | null;
  isDefault?: boolean;
  codec?: string | null;
  isSupported?: boolean;
  /** The track the player chose (Android, patched expo-video). */
  isSelected?: boolean;
}

export type AudioNotice =
  | { kind: 'fallback'; message: string }
  | { kind: 'none'; message: string };

const UNKNOWN_FORMAT = 'Unknown format';

// Media3 1.9.0 MimeTypes strings, lower-case. Parameterised ones match whole.
const FORMAT_NAMES = new Map<string, string>(Object.entries({
  'audio/vnd.dts': 'DTS',
  'audio/vnd.dts.hd': 'DTS-HD',
  'audio/vnd.dts.hd;profile=lbr': 'DTS Express',
  'audio/vnd.dts.uhd;profile=p2': 'DTS:X',
  'audio/vnd.dts.uhd': 'DTS:X',
  'audio/true-hd': 'TrueHD',
  'audio/ac3': 'AC3',
  'audio/eac3': 'E-AC3',
  'audio/eac3-joc': 'E-AC3 Atmos',
  'audio/ac4': 'AC-4',
  'audio/mp4a-latm': 'AAC',
  'audio/mpeg': 'MP3',
  'audio/mp3': 'MP3',
  'audio/flac': 'FLAC',
  'audio/opus': 'Opus',
  'audio/vorbis': 'Vorbis',
  'audio/alac': 'ALAC',
  'audio/raw': 'PCM',
  'audio/x-unknown': UNKNOWN_FORMAT,
}));

export function audioFormatName(codec: string | null | undefined): string {
  const mime = (codec ?? '').trim().toLowerCase().replace(/\s*;\s*/g, ';');
  if (mime === '') return UNKNOWN_FORMAT;
  const exact = FORMAT_NAMES.get(mime);
  if (exact) return exact;
  const base = mime.split(';')[0];
  const known = FORMAT_NAMES.get(base);
  if (known) return known;
  const bare = base.replace(/^audio\//, '').trim();
  return bare === '' ? UNKNOWN_FORMAT : bare.toUpperCase();
}

export function isAudioTrackSupported(track: AudioTrackInfo): boolean {
  return track.isSupported !== false;
}

function trackLabel(track: AudioTrackInfo): string {
  return track.label || track.language || 'Unknown';
}

export function audioNotice(
  tracks: AudioTrackInfo[],
  playingId: string | null | undefined,
): AudioNotice | null {
  if (tracks.length === 0) return null;
  const lead = tracks.find((track) => track.isDefault) ?? tracks[0];
  if (isAudioTrackSupported(lead)) return null;

  const format = audioFormatName(lead.codec);
  // The reported playing track, else the one the player says it selected,
  // else the first supported one (what ExoPlayer would pick on an old build).
  const supported = tracks.filter(isAudioTrackSupported);
  const playing =
    supported.find((track) => playingId != null && track.id === playingId) ??
    supported.find((track) => track.isSelected === true) ??
    supported[0];

  if (!playing) {
    return { kind: 'none', message: `This video's audio (${format}) can't be played on this device` };
  }
  return {
    kind: 'fallback',
    message: `${format} audio isn't supported on this device — playing ${trackLabel(playing)} (${audioFormatName(playing.codec)})`,
  };
}

export function unsupportedSuffix(track: AudioTrackInfo): string | null {
  if (isAudioTrackSupported(track)) return null;
  return ` · ${audioFormatName(track.codec)} — not supported`;
}

/**
 * Show memory for audio, never landing on an unplayable track: the remembered
 * match if it plays, else the first playable track in the remembered
 * language/name (the index is dropped — a position in another file's list
 * says nothing about a different track). Null leaves the player's choice.
 */
export function matchPlayableTrack<T extends AudioTrackInfo>(tracks: T[], memory: TrackMemory): T | null {
  const match = matchTrack(tracks, memory);
  if (!match || isAudioTrackSupported(match)) return match;
  return matchTrack(tracks.filter(isAudioTrackSupported), { ...memory, index: null });
}

/**
 * Switches to the remembered track and returns its name, or null when this file
 * has none that plays. Does not ask whether `player.audioTrack` is that track
 * already: after one file follows another in the same player it still names the
 * choice made in the last one, and ids repeat from file to file.
 */
export function restoreAudio<T extends AudioTrackInfo>(
  player: { audioTrack: T | null },
  tracks: T[],
  memory: TrackMemory,
): string | null {
  const track = matchPlayableTrack(tracks, memory);
  if (!track) return null;
  player.audioTrack = track;
  return track.label || track.language || track.name || null;
}
