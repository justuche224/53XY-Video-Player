import { Children, type ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';

import { AppText } from './app-text';
import { RADIUS } from '@/theme/resolve-theme';
import { useTheme } from '@/theme/theme-provider';

export interface SegmentedCardRadii {
  borderTopLeftRadius: number;
  borderTopRightRadius: number;
  borderBottomLeftRadius: number;
  borderBottomRightRadius: number;
}

/**
 * Pixel / Android 16 Material 3 Expressive segmented card radii:
 * outer ends of the group take a generous corner (`outer`, default 20dp),
 * while adjoining inner edges tighten to `inner` (4dp) across a 2dp gap.
 */
export function segmentedCardRadii(
  index: number,
  count: number,
  outer: number = RADIUS.lg,
  inner: number = RADIUS.xs,
): SegmentedCardRadii {
  const isFirst = index === 0;
  const isLast = index === count - 1;
  return {
    borderTopLeftRadius: isFirst ? outer : inner,
    borderTopRightRadius: isFirst ? outer : inner,
    borderBottomLeftRadius: isLast ? outer : inner,
    borderBottomRightRadius: isLast ? outer : inner,
  };
}

/**
 * M3 Expressive segmented list group: each item is its own tonal surface tile
 * separated by a 2dp gap of page background, with large outer corners and small
 * inner corners — matching Android 16 / Pixel Settings instead of hairline-divided
 * boxes.
 */
export function SettingsGroup({
  label,
  children,
}: {
  label?: string;
  children: ReactNode;
  /** Retained for caller compatibility; segmented cards replace hairline dividers. */
  insetDividers?: boolean;
}) {
  const { colors, spacing, radius, elevation } = useTheme();
  const items = Children.toArray(children).filter(Boolean);

  return (
    <View style={{ gap: spacing.sm }}>
      {label ? (
        <AppText
          variant="label"
          color={colors.primary ?? colors.onSurfaceVariant ?? colors.onSurface}
          style={{ paddingHorizontal: spacing.md }}>
          {label}
        </AppText>
      ) : null}
      <View style={{ gap: 2 }}>
        {items.map((child, i) => {
          const corners: ViewStyle = segmentedCardRadii(i, items.length, radius.lg, radius.xs);
          return (
            <View
              key={i}
              style={[
                corners,
                {
                  backgroundColor: elevation(2),
                  // Clips child ripples cleanly to each segmented tile's corners.
                  overflow: 'hidden',
                  paddingHorizontal: spacing.xs,
                },
              ]}>
              {child}
            </View>
          );
        })}
      </View>
    </View>
  );
}
