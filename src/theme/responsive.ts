/**
 * Pure Material 3 window-size class and adaptive layout math.
 * Kept free of React / RN imports so every breakpoint can be unit-tested
 * deterministically across phone, landscape, foldable, and tablet geometries.
 */

export type WidthClass = 'compact' | 'medium' | 'expanded';
export type HeightClass = 'compact' | 'medium' | 'expanded';
export type NavMode = 'bottom' | 'rail';

/** Material 3 width breakpoints (dp). */
export const MEDIUM_WIDTH = 600;
export const EXPANDED_WIDTH = 840;

/** Material 3 height breakpoints (dp). */
export const COMPACT_HEIGHT = 480;
export const EXPANDED_HEIGHT = 900;

/** Navigation Rail width (dp), excluding left safe-area inset. */
export const NAV_RAIL_WIDTH = 80;

/** Reading / single-column list max width on medium & expanded screens (dp). */
export const CONTENT_MAX_WIDTH = 720;

/** Max width for bottom sheets and dialogs on medium & expanded screens (dp). */
export const SHEET_MAX_WIDTH = 520;

export interface ResponsiveLayout {
  width: number;
  height: number;
  widthClass: WidthClass;
  heightClass: HeightClass;
  isLandscape: boolean;
  /** Short landscape window (e.g. phone rotated sideways: width >= 600 or landscape, height < 480). */
  isShortLandscape: boolean;
  navMode: NavMode;
  /** Available width inside a tab screen after accounting for the Navigation Rail. */
  contentWidth: number;
  /** Number of columns for the Home library grid. */
  gridColumns: number;
  /** Number of columns for the Moments grid. */
  momentColumns: number;
  /** Number of columns for the Playlists list/grid. */
  playlistColumns: number;
  /** Master-detail split layout for Settings. */
  twoPaneSettings: boolean;
  /** Sidebar hero + episode list split layout for Group detail. */
  twoPaneGroup: boolean;
  /** Side-by-side frame + metadata/actions layout for Moment detail. */
  twoPaneMoment: boolean;
  /** Side-by-side stage + copy layout for Onboarding. */
  sideBySideOnboarding: boolean;
  /** Horizontal screen gutter (dp). */
  horizontalPadding: number;
}

export function getWidthClass(width: number): WidthClass {
  if (width >= EXPANDED_WIDTH) return 'expanded';
  if (width >= MEDIUM_WIDTH) return 'medium';
  return 'compact';
}

export function getHeightClass(height: number): HeightClass {
  if (height >= EXPANDED_HEIGHT) return 'expanded';
  if (height >= COMPACT_HEIGHT) return 'medium';
  return 'compact';
}

export function computeGridColumns(
  availableWidth: number,
  {
    minTileWidth = 168,
    minCols = 2,
    maxCols = 5,
    horizontalPadding = 32,
  }: {
    minTileWidth?: number;
    minCols?: number;
    maxCols?: number;
    horizontalPadding?: number;
  } = {},
): number {
  const usable = Math.max(0, availableWidth - horizontalPadding);
  const raw = Math.floor(usable / minTileWidth);
  return Math.max(minCols, Math.min(maxCols, raw));
}

export function computeLayout(width: number, height: number): ResponsiveLayout {
  const safeW = Math.max(0, width);
  const safeH = Math.max(0, height);
  const widthClass = getWidthClass(safeW);
  const heightClass = getHeightClass(safeH);
  const isLandscape = safeW > safeH;
  const isShortLandscape = isLandscape && heightClass === 'compact';
  const navMode: NavMode = widthClass === 'compact' ? 'bottom' : 'rail';
  const contentWidth = navMode === 'rail' ? Math.max(0, safeW - NAV_RAIL_WIDTH) : safeW;
  const horizontalPadding = widthClass === 'compact' ? 16 : 24;

  return {
    width: safeW,
    height: safeH,
    widthClass,
    heightClass,
    isLandscape,
    isShortLandscape,
    navMode,
    contentWidth,
    gridColumns: computeGridColumns(contentWidth, {
      minTileWidth: 168,
      minCols: 2,
      maxCols: 5,
      horizontalPadding: horizontalPadding * 2,
    }),
    momentColumns: computeGridColumns(contentWidth, {
      minTileWidth: 175,
      minCols: 2,
      maxCols: 4,
      horizontalPadding: horizontalPadding * 2,
    }),
    playlistColumns: contentWidth >= 720 ? 2 : 1,
    twoPaneSettings: contentWidth >= 720,
    twoPaneGroup: safeW >= EXPANDED_WIDTH,
    twoPaneMoment: safeW >= 720 || (safeW >= MEDIUM_WIDTH && isLandscape),
    sideBySideOnboarding: (safeW >= MEDIUM_WIDTH && isLandscape) || safeW >= EXPANDED_WIDTH,
    horizontalPadding,
  };
}
