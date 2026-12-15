import {
  computeGridColumns,
  computeLayout,
  getHeightClass,
  getWidthClass,
  NAV_RAIL_WIDTH,
} from '../responsive';

describe('window size classes', () => {
  it('classifies widths at Material 3 breakpoints', () => {
    expect(getWidthClass(360)).toBe('compact');
    expect(getWidthClass(599)).toBe('compact');
    expect(getWidthClass(600)).toBe('medium');
    expect(getWidthClass(839)).toBe('medium');
    expect(getWidthClass(840)).toBe('expanded');
    expect(getWidthClass(1280)).toBe('expanded');
  });

  it('classifies heights at Material 3 breakpoints', () => {
    expect(getHeightClass(360)).toBe('compact');
    expect(getHeightClass(479)).toBe('compact');
    expect(getHeightClass(480)).toBe('medium');
    expect(getHeightClass(899)).toBe('medium');
    expect(getHeightClass(900)).toBe('expanded');
  });
});

describe('computeGridColumns', () => {
  it('respects minCols and maxCols clamps', () => {
    expect(computeGridColumns(200)).toBe(2);
    expect(computeGridColumns(2000)).toBe(5);
  });

  it('scales up smoothly with available width', () => {
    expect(computeGridColumns(360)).toBe(2);
    expect(computeGridColumns(600)).toBe(3);
    expect(computeGridColumns(800)).toBe(4);
    expect(computeGridColumns(1000)).toBe(5);
  });
});

describe('computeLayout across device form factors', () => {
  it('phone portrait (360x800): compact bottom nav, 2-col grids, single-pane', () => {
    const l = computeLayout(360, 800);
    expect(l.widthClass).toBe('compact');
    expect(l.heightClass).toBe('medium');
    expect(l.isLandscape).toBe(false);
    expect(l.isShortLandscape).toBe(false);
    expect(l.navMode).toBe('bottom');
    expect(l.contentWidth).toBe(360);
    expect(l.gridColumns).toBe(2);
    expect(l.momentColumns).toBe(2);
    expect(l.playlistColumns).toBe(1);
    expect(l.twoPaneSettings).toBe(false);
    expect(l.twoPaneGroup).toBe(false);
    expect(l.twoPaneMoment).toBe(false);
    expect(l.sideBySideOnboarding).toBe(false);
    expect(l.horizontalPadding).toBe(16);
  });

  it('phone landscape (800x360): rail nav, short landscape, 3-4 cols, side-by-side moment & onboarding', () => {
    const l = computeLayout(800, 360);
    expect(l.widthClass).toBe('medium');
    expect(l.heightClass).toBe('compact');
    expect(l.isLandscape).toBe(true);
    expect(l.isShortLandscape).toBe(true);
    expect(l.navMode).toBe('rail');
    expect(l.contentWidth).toBe(800 - NAV_RAIL_WIDTH);
    expect(l.gridColumns).toBeGreaterThanOrEqual(3);
    expect(l.momentColumns).toBeGreaterThanOrEqual(3);
    expect(l.twoPaneMoment).toBe(true);
    expect(l.sideBySideOnboarding).toBe(true);
    expect(l.twoPaneGroup).toBe(false);
  });

  it('foldable cover screen (380x840): compact bottom nav', () => {
    const l = computeLayout(380, 840);
    expect(l.widthClass).toBe('compact');
    expect(l.navMode).toBe('bottom');
    expect(l.gridColumns).toBe(2);
  });

  it('foldable unfolded portrait (674x841): medium rail nav, 3-col grid, single-pane settings', () => {
    const l = computeLayout(674, 841);
    expect(l.widthClass).toBe('medium');
    expect(l.isLandscape).toBe(false);
    expect(l.navMode).toBe('rail');
    expect(l.contentWidth).toBe(674 - NAV_RAIL_WIDTH);
    expect(l.gridColumns).toBe(3);
    expect(l.momentColumns).toBe(3);
    expect(l.twoPaneSettings).toBe(false);
    expect(l.twoPaneGroup).toBe(false);
  });

  it('foldable unfolded landscape (841x674): expanded rail nav, two-pane everything', () => {
    const l = computeLayout(841, 674);
    expect(l.widthClass).toBe('expanded');
    expect(l.isLandscape).toBe(true);
    expect(l.isShortLandscape).toBe(false);
    expect(l.navMode).toBe('rail');
    expect(l.gridColumns).toBe(4);
    expect(l.twoPaneSettings).toBe(true);
    expect(l.twoPaneGroup).toBe(true);
    expect(l.twoPaneMoment).toBe(true);
    expect(l.sideBySideOnboarding).toBe(true);
  });

  it('tablet portrait (800x1280): medium rail nav, 4-col grid, two-pane settings & moment', () => {
    const l = computeLayout(800, 1280);
    expect(l.widthClass).toBe('medium');
    expect(l.heightClass).toBe('expanded');
    expect(l.navMode).toBe('rail');
    expect(l.contentWidth).toBe(720);
    expect(l.gridColumns).toBe(4);
    expect(l.twoPaneSettings).toBe(true);
    expect(l.twoPaneMoment).toBe(true);
  });

  it('tablet landscape (1280x800): expanded rail nav, 5-col grid, 4-col moments, 2-col playlists, all two-pane', () => {
    const l = computeLayout(1280, 800);
    expect(l.widthClass).toBe('expanded');
    expect(l.navMode).toBe('rail');
    expect(l.gridColumns).toBe(5);
    expect(l.momentColumns).toBe(4);
    expect(l.playlistColumns).toBe(2);
    expect(l.twoPaneSettings).toBe(true);
    expect(l.twoPaneGroup).toBe(true);
    expect(l.twoPaneMoment).toBe(true);
    expect(l.sideBySideOnboarding).toBe(true);
  });

  it('narrow split-screen (320x700): gracefully falls back to compact', () => {
    const l = computeLayout(320, 700);
    expect(l.widthClass).toBe('compact');
    expect(l.navMode).toBe('bottom');
    expect(l.gridColumns).toBe(2);
    expect(l.momentColumns).toBe(2);
  });
});
