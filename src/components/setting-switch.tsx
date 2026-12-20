import { Switch as ComposeSwitch } from '@expo/ui/jetpack-compose';
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Switch as RNSwitch, View } from 'react-native';

import { AppText } from './app-text';
import { ExpressiveHost, useCanUseCompose } from './expressive-host';
import { useTheme } from '@/theme/theme-provider';

/**
 * Material 3 Expressive switch row: uses Jetpack Compose's native M3 `Switch`
 * on Android (with full-row tap target + haptic tick) and falls back to RN's
 * `Switch` on non-Android / Jest.
 */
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
  const { colors, spacing, isDark } = useTheme();
  const canUseCompose = useCanUseCompose();

  const handleToggle = (next: boolean) => {
    void Haptics.selectionAsync();
    onValueChange(next);
  };

  return (
    <Pressable
      onPress={() => handleToggle(!value)}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      android_ripple={{ color: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }}
      style={[
        styles.container,
        { paddingVertical: spacing.md, paddingHorizontal: spacing.sm, gap: spacing.md },
      ]}>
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
      {canUseCompose ? (
        <ExpressiveHost matchContents>
          <ComposeSwitch
            value={value}
            onCheckedChange={handleToggle}
            colors={{
              checkedThumbColor: colors.onPrimary,
              checkedTrackColor: colors.primary,
              checkedBorderColor: colors.primary,
              checkedIconColor: colors.primary,
              uncheckedThumbColor: colors.outline,
              uncheckedTrackColor: colors.surfaceContainerHighest ?? colors.surfaceVariant,
              uncheckedBorderColor: colors.outline,
              uncheckedIconColor: colors.surfaceContainerHighest ?? colors.surfaceVariant,
            }}
          />
        </ExpressiveHost>
      ) : (
        <RNSwitch
          value={value}
          onValueChange={handleToggle}
          trackColor={{
            true: colors.primary,
            false: colors.surfaceContainerHighest ?? colors.surfaceVariant,
          }}
          thumbColor={value ? (colors.onPrimary ?? '#fff') : (colors.outline ?? '#888')}
        />
      )}
    </Pressable>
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
