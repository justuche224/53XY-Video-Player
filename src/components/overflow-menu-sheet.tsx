import { Pressable, StyleSheet } from 'react-native';

import { AppIcon, type AppIconName } from './app-icon';
import { AppText } from './app-text';
import { ExpressiveSheet } from './expressive-sheet';
import { useTheme } from '@/theme/theme-provider';

export interface OverflowAction {
  icon: AppIconName;
  label: string;
  onPress: () => void;
}

/**
 * Bottom sheet listing the contextual app bar's lower-frequency actions.
 */
export function OverflowMenuSheet({
  visible,
  actions,
  onClose,
}: {
  visible: boolean;
  actions: OverflowAction[];
  onClose: () => void;
}) {
  const { colors, radius, spacing } = useTheme();

  return (
    <ExpressiveSheet
      visible={visible}
      onDismiss={onClose}
      contentStyle={{ paddingHorizontal: spacing.lg }}>
      {actions.map((action) => (
        <Pressable
          key={action.label}
          style={({ pressed }) => [
            styles.row,
            {
              gap: spacing.md,
              paddingVertical: spacing.md,
              paddingHorizontal: spacing.sm,
              borderRadius: radius.md,
              minHeight: 48,
              backgroundColor: pressed ? (colors.surfaceContainerHigh ?? 'transparent') : 'transparent',
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={() => {
            onClose();
            requestAnimationFrame(action.onPress);
          }}>
          <AppIcon name={action.icon} size={22} color={colors.onSurface} />
          <AppText variant="body">{action.label}</AppText>
        </Pressable>
      ))}
    </ExpressiveSheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
