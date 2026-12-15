import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { CONTENT_MAX_WIDTH, SHEET_MAX_WIDTH } from '@/theme/responsive';

/**
 * Centers single-column content and caps its width on medium/expanded screens
 * so lists, forms, and settings don't stretch edge-to-edge on tablets.
 */
export function ConstrainedContent({
  children,
  maxWidth = CONTENT_MAX_WIDTH,
  flex = false,
  style,
}: {
  children: ReactNode;
  maxWidth?: number;
  flex?: boolean;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.container, flex && styles.flex, { maxWidth }, style]}>
      {children}
    </View>
  );
}

/**
 * Style override for bottom sheets and modal dialogs on medium/expanded screens:
 * caps width to `SHEET_MAX_WIDTH` and centers horizontally.
 */
export function adaptiveSheetStyle(isWide: boolean, maxWidth = SHEET_MAX_WIDTH): ViewStyle {
  if (!isWide) return {};
  return {
    maxWidth,
    alignSelf: 'center',
  };
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignSelf: 'center',
  },
  flex: {
    flex: 1,
  },
});
