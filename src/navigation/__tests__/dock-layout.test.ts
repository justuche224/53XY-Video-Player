import { DOCK, dockSizes, expandedTabWidth, splitDockRoutes } from '../dock-layout';

const route = (name: string) => ({ key: `${name}-key`, name });

describe('splitDockRoutes', () => {
  it('pins settings to the round button and keeps the rest, in order, in the pill', () => {
    const routes = ['index', 'playlists', 'history', 'moments', 'settings'].map(route);
    const { tabs, pinned } = splitDockRoutes(routes);
    expect(tabs.map((r) => r.name)).toEqual(['index', 'playlists', 'history', 'moments']);
    expect(pinned?.name).toBe('settings');
  });

  it('keeps every route in the pill when there is no settings route', () => {
    const { tabs, pinned } = splitDockRoutes(['index', 'history'].map(route));
    expect(tabs.map((r) => r.name)).toEqual(['index', 'history']);
    expect(pinned).toBeUndefined();
  });
});

describe('expandedTabWidth', () => {
  it('fits icon, gap and label inside the selected pill', () => {
    const chrome = DOCK.padStart + DOCK.icon + DOCK.labelGap + DOCK.padEnd;
    expect(expandedTabWidth(40, 100)).toBe(chrome + 40);
  });

  it('caps the label so a long one truncates instead of overflowing', () => {
    const chrome = DOCK.padStart + DOCK.icon + DOCK.labelGap + DOCK.padEnd;
    expect(expandedTabWidth(90, 60)).toBe(chrome + 60);
  });
});

// The whole dock: pill padding, one selected tab, the idle tabs, the gap and the
// round button.
function dockWidth(available: number, tabCount: number, widestLabel: number) {
  const { tabWidth, labelMax } = dockSizes({ available, tabCount, widestLabel });
  return (
    DOCK.padX * 2 +
    (tabCount - 1) * tabWidth +
    expandedTabWidth(widestLabel, labelMax) +
    DOCK.gap +
    DOCK.height
  );
}

describe('dockSizes', () => {
  it('uses full-size idle tabs when there is room', () => {
    // A 411dp phone less the screen-edge margins.
    const sizes = dockSizes({ available: 411 - DOCK.marginX * 2, tabCount: 4, widestLabel: 62 });
    expect(sizes.tabWidth).toBe(DOCK.tabMax);
    expect(sizes.labelMax).toBeGreaterThanOrEqual(62);
  });

  it('narrows idle tabs on a 384dp phone so the widest label still fits whole', () => {
    const available = 384 - DOCK.marginX * 2;
    const sizes = dockSizes({ available, tabCount: 4, widestLabel: 62 });
    expect(sizes.tabWidth).toBeLessThan(DOCK.tabMax);
    expect(sizes.tabWidth).toBeGreaterThanOrEqual(48);
    expect(sizes.labelMax).toBeGreaterThanOrEqual(62);
    expect(dockWidth(available, 4, 62)).toBeLessThanOrEqual(available);
  });

  it('stops shrinking idle tabs at the minimum and truncates the label instead', () => {
    const available = 320 - DOCK.marginX * 2;
    const sizes = dockSizes({ available, tabCount: 4, widestLabel: 62 });
    expect(sizes.tabWidth).toBe(DOCK.tabMin);
    expect(sizes.labelMax).toBeLessThan(62);
    expect(dockWidth(available, 4, 62)).toBeLessThanOrEqual(available);
  });

  it('truncates rather than overflowing when large text makes labels wide', () => {
    const available = 384 - DOCK.marginX * 2;
    const sizes = dockSizes({ available, tabCount: 4, widestLabel: 140 });
    expect(sizes.labelMax).toBeLessThan(140);
    expect(dockWidth(available, 4, 140)).toBeLessThanOrEqual(available);
  });

  it('never returns a negative label width', () => {
    expect(dockSizes({ available: 120, tabCount: 4, widestLabel: 62 }).labelMax).toBe(0);
  });

  it('gives a lone tab the full idle width', () => {
    expect(dockSizes({ available: 360, tabCount: 1, widestLabel: 62 }).tabWidth).toBe(DOCK.tabMax);
  });
});
