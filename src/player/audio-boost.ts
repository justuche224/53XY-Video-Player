export const AUDIO_BOOST_LEVELS = [0, 300, 600, 900, 1200, 1500] as const;

export type AudioBoostGainMb = (typeof AUDIO_BOOST_LEVELS)[number];

export const DEFAULT_AUDIO_BOOST_MB: AudioBoostGainMb = 0;

export const AUDIO_BOOST_SETTING_KEY = 'player.audioBoostMb';

export function parseAudioBoost(raw: string | null | undefined): AudioBoostGainMb {
  if (raw == null) return DEFAULT_AUDIO_BOOST_MB;
  const trimmed = raw.trim();
  return AUDIO_BOOST_LEVELS.find((level) => String(level) === trimmed) ?? DEFAULT_AUDIO_BOOST_MB;
}

export function formatAudioBoost(gainMb: number): string {
  if (!Number.isFinite(gainMb) || gainMb <= 0) return 'Off';
  return `+${Math.round(gainMb / 100)} dB`;
}
