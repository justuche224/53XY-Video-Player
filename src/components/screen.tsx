// src/components/screen.tsx
import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

// Matches SafeAreaView's own default, so only screens that opt out change.
const DEFAULT_EDGES: Edge[] = ['top', 'right', 'bottom', 'left'];

export function Screen({
  children,
  style,
  edges = DEFAULT_EDGES,
  inTabShell = false,
}: {
  children: ReactNode;
  style?: ViewStyle;
  /**
   * Which safe-area insets to apply. Home drops `top` so the hero banner can draw
   * under the status bar; its pinned header applies the inset itself instead.
   */
  edges?: Edge[];
  /**
   * Set on top-level tab screens so `Screen` drops `left` when the left
   * Navigation Rail is active (the rail consumes `insets.left`) and drops
   * `bottom` when the floating pill dock is active so content scrolls edge-to-edge
   * behind it.
   */
  inTabShell?: boolean;
}) {
  const { colors } = useTheme();
  const { navMode } = useLayout();
  const effectiveEdges = inTabShell
    ? edges.filter((e) => (navMode === 'rail' ? e !== 'left' : e !== 'bottom'))
    : edges;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <SafeAreaView style={[styles.safe, style]} edges={effectiveEdges}>
        {children}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
});
