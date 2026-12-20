import { StyleSheet, Switch, View } from 'react-native';

import { AppText } from './app-text';
import { useTheme } from '@/theme/theme-provider';

export function SettingSwitch({
  label,
  subtitle,
  value,
  onValueChange,
}: {
  label: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
}) {
  const { colors, spacing } = useTheme();

  return (
    <View style={[styles.container, { paddingVertical: spacing.md, paddingHorizontal: spacing.sm, gap: spacing.md }]}>
      <View style={styles.copy}>
        <AppText variant="title" color={colors.onSurface}>
          {label}
        </AppText>
        {subtitle ? (
          <AppText variant="meta" color={colors.onSurfaceVariant ?? colors.onSurface}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ true: colors.primary, false: colors.surfaceContainerHighest ?? colors.surfaceVariant }}
        thumbColor={value ? (colors.onPrimary ?? '#fff') : (colors.outline ?? '#888')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
});
