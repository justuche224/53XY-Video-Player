import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from './app-text';
import { IconButton } from './icon-button';
import { OverflowMenuSheet, type OverflowAction } from './overflow-menu-sheet';
import { useTheme } from '@/theme/theme-provider';

export type { OverflowAction } from './overflow-menu-sheet';

/**
 * Floating M3 Expressive vibrant selection toolbar (`primaryContainer` pill)
 * hovering over the top inset while items are selected.
 */
export function ContextualAppBar({
  selectedCount,
  onClearSelection,
  onPlay,
  onShare,
  onDelete,
  overflowActions,
}: {
  selectedCount: number;
  onClearSelection: () => void;
  /** Omit to hide the Play icon — used when Play has no single unambiguous target. */
  onPlay?: () => void;
  onShare: () => void;
  onDelete: () => void;
  overflowActions: OverflowAction[];
}) {
  const { colors, radius, spacing, shadow, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [overflowOpen, setOverflowOpen] = useState(false);

  const containerBg = colors.primaryContainer ?? colors.surfaceContainerHigh ?? colors.surfaceVariant;
  const contentFg = colors.onPrimaryContainer ?? colors.onSurface;

  return (
    <>
      <Animated.View
        entering={reducedMotion ? undefined : FadeInUp.springify().damping(22).stiffness(360)}
        exiting={reducedMotion ? undefined : FadeOutUp.duration(140)}
        style={[
          styles.pinned,
          {
            top: insets.top + spacing.xs,
            left: spacing.md,
            right: spacing.md,
            borderRadius: radius.pill,
            paddingHorizontal: spacing.sm,
            paddingVertical: spacing.xs,
            backgroundColor: containerBg,
            boxShadow: isDark ? 'none' : shadow(2),
          },
        ]}>
        <View style={[styles.row, { gap: spacing.xs, minHeight: 48 }]}>
          <IconButton
            name="close"
            tone="plain"
            tint={contentFg}
            onPress={onClearSelection}
            accessibilityLabel="Clear selection"
          />
          <AppText variant="title" color={contentFg} style={{ flex: 1, paddingLeft: spacing.xs }}>
            {selectedCount}
          </AppText>
          {onPlay ? (
            <IconButton
              name="play_arrow"
              tone="plain"
              tint={contentFg}
              onPress={onPlay}
              accessibilityLabel="Play selected"
            />
          ) : null}
          <IconButton
            name="share"
            tone="plain"
            tint={contentFg}
            onPress={onShare}
            accessibilityLabel="Share selected"
          />
          <IconButton
            name="delete"
            tone="plain"
            tint={contentFg}
            onPress={onDelete}
            accessibilityLabel="Delete selected"
          />
          {overflowActions.length > 0 ? (
            <IconButton
              name="more_vert"
              tone="plain"
              tint={contentFg}
              onPress={() => setOverflowOpen(true)}
              accessibilityLabel="More actions"
            />
          ) : null}
        </View>
      </Animated.View>
      <OverflowMenuSheet
        visible={overflowOpen}
        actions={overflowActions}
        onClose={() => setOverflowOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  pinned: { position: 'absolute', zIndex: 25 },
  row: { flexDirection: 'row', alignItems: 'center' },
});
