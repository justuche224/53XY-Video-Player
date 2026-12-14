export interface AudioTrackInfo {
  id?: string;
  label: string;
  language: string;
  isDefault?: boolean;
  codec?: string | null;
  isSupported?: boolean;
}

export type AudioNotice =
  | { kind: 'fallback'; message: string }
  | { kind: 'none'; message: string };

const UNKNOWN_FORMAT = 'Unknown format';

// Media3 1.9.0 MimeTypes strings, lower-case. Parameterised ones match whole.
const FORMAT_NAMES: Record<string, string> = {
  'audio/vnd.dts': 'DTS',
  'audio/vnd.dts.hd': 'DTS-HD',
  'audio/vnd.dts.hd;profile=lbr': 'DTS Express',
  'audio/vnd.dts.uhd;profile=p2': 'DTS:X',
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
};

export function audioFormatName(codec: string | null | undefined): string {
  const mime = (codec ?? '').trim().toLowerCase().replace(/\s*;\s*/g, ';');
  if (mime === '') return UNKNOWN_FORMAT;
  const exact = FORMAT_NAMES[mime];
  if (exact) return exact;
  const base = mime.split(';')[0];
  const known = FORMAT_NAMES[base];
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
  const playing =
    tracks.find(
      (track) => playingId != null && track.id === playingId && isAudioTrackSupported(track),
    ) ?? tracks.find(isAudioTrackSupported);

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
