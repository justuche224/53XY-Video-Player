import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

import { computeLayout, type ResponsiveLayout } from './responsive';

/**
 * Reactive Material 3 window-size class and adaptive layout tokens.
 * Recomputes automatically on orientation change, foldable fold/unfold,
 * and Android multi-window split-screen resizes.
 */
export function useLayout(): ResponsiveLayout {
  const { width, height } = useWindowDimensions();
  return useMemo(() => computeLayout(width, height), [width, height]);
}
