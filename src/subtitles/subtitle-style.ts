export const SUBTITLE_SIZES = ['s', 'm', 'l', 'xl'] as const;
export const SUBTITLE_BG_OPTIONS = [0, 0.45, 0.75] as const;
export const SUBTITLE_POSITIONS = ['low', 'default', 'high'] as const;

export type SubtitleSize = (typeof SUBTITLE_SIZES)[number];
export type SubtitleBgOpacity = (typeof SUBTITLE_BG_OPTIONS)[number];
export type SubtitlePosition = (typeof SUBTITLE_POSITIONS)[number];

export interface SubtitleStyle {
  size: SubtitleSize;
  bgOpacity: SubtitleBgOpacity;
  position: SubtitlePosition;
  bold: boolean;
}

export const DEFAULT_SUBTITLE_STYLE: Readonly<SubtitleStyle> = {
  size: 'm',
  bgOpacity: 0,
  position: 'default',
  bold: false,
};

export const SUBTITLE_FONT_SIZES: Readonly<Record<SubtitleSize, number>> = {
  s: 14,
  m: 17,
  l: 20,
  xl: 24,
};

const RESTING_OFFSETS: Readonly<Record<SubtitlePosition, number>> = {
  low: 12,
  default: 24,
  high: 56,
};

const LIFTED_OFFSETS: Readonly<Record<SubtitlePosition, number>> = {
  low: 96,
  default: 96,
  high: 128,
};

export function parseSubtitleSize(value: string | null): SubtitleSize {
  return SUBTITLE_SIZES.find((option) => option === value)
    ?? DEFAULT_SUBTITLE_STYLE.size;
}

export function parseSubtitleBgOpacity(value: string | null): SubtitleBgOpacity {
  if (value === null || value.trim() === '') return DEFAULT_SUBTITLE_STYLE.bgOpacity;
  const parsed = Number(value);
  return SUBTITLE_BG_OPTIONS.find((option) => option === parsed)
    ?? DEFAULT_SUBTITLE_STYLE.bgOpacity;
}

export function parseSubtitlePosition(value: string | null): SubtitlePosition {
  return SUBTITLE_POSITIONS.find((option) => option === value)
    ?? DEFAULT_SUBTITLE_STYLE.position;
}

export function parseSubtitleBool(value: string | null): boolean {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return DEFAULT_SUBTITLE_STYLE.bold;
}

/**
 * Computes the bottom offset (px) for the subtitle overlay, accounting for
 * safe-area bottom inset, whether the player controls bar is visible (`lifted`),
 * and the user's preferred vertical position.
 */
export function resolveSubtitleBottomOffset(
  lifted: boolean,
  position: SubtitlePosition,
  bottomInset: number,
): number {
  const inset = Math.max(0, bottomInset);
  const base = lifted ? LIFTED_OFFSETS[position] : RESTING_OFFSETS[position];
  return base + inset;
}
