// Pure sizing for the floating bottom dock, laid out like Google Photos: a pill
// of tabs where the selected tab widens to show its label beside the icon, and a
// round button pinned to the pill's right.

/** The route that leaves the pill and becomes the round button. */
export const DOCK_PINNED_ROUTE = 'settings';

export const DOCK = {
  /** Height of the pill, and the diameter of the round button. */
  height: 60,
  /** Height of the selected-state pill (and circle) drawn inside them. */
  indicator: 44,
  /** Pill inset on each side: centres the indicator the same way vertically. */
  padX: 8,
  /** Space between the pill and the round button. */
  gap: 8,
  /** Smallest space left between the dock and either screen edge. */
  marginX: 12,
  icon: 24,
  /** Icon → label, inside the selected tab. */
  labelGap: 6,
  /** Indicator edge → icon, inside the selected tab. */
  padStart: 14,
  /** Label → indicator edge, inside the selected tab. */
  padEnd: 16,
  /** Width of an idle (icon-only) tab when there is room. */
  tabMax: 52,
  /** Idle tabs never shrink below this; labels truncate instead. */
  tabMin: 40,
} as const;

const SELECTED_CHROME = DOCK.padStart + DOCK.icon + DOCK.labelGap + DOCK.padEnd;

export function splitDockRoutes<T extends { name: string }>(
  routes: readonly T[],
  pinnedName: string = DOCK_PINNED_ROUTE,
): { tabs: T[]; pinned: T | undefined } {
  return {
    tabs: routes.filter((r) => r.name !== pinnedName),
    pinned: routes.find((r) => r.name === pinnedName),
  };
}

/** Width of the selected tab for a label of `labelWidth`, capped at `labelMax`. */
export function expandedTabWidth(labelWidth: number, labelMax: number): number {
  return SELECTED_CHROME + Math.min(labelWidth, labelMax);
}

/**
 * Sizes the pill's tabs so the dock fits in `available` dp (the window width less
 * insets and edge margins). Idle tabs are full width when there's room, then
 * narrow down to `tabMin` so the widest label still shows whole; past that the
 * label is capped at `labelMax` and truncates. Both values depend only on the
 * widest label, so the idle tabs don't change size as the selection moves.
 */
export function dockSizes({
  available,
  tabCount,
  widestLabel,
}: {
  available: number;
  tabCount: number;
  widestLabel: number;
}): { tabWidth: number; labelMax: number } {
  const pillRoom = available - DOCK.gap - DOCK.height - DOCK.padX * 2;
  const idleCount = Math.max(0, tabCount - 1);
  const widestSelected = SELECTED_CHROME + widestLabel;

  const tabWidth =
    idleCount === 0
      ? DOCK.tabMax
      : Math.min(DOCK.tabMax, Math.max(DOCK.tabMin, Math.floor((pillRoom - widestSelected) / idleCount)));

  const labelMax = Math.max(0, pillRoom - idleCount * tabWidth - SELECTED_CHROME);
  return { tabWidth, labelMax };
}
