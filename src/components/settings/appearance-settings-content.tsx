import { Pressable, ScrollView, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { SettingsGroup } from '@/components/settings-group';
import { SettingSwitch } from '@/components/setting-switch';
import { THEME_MODES, type ThemeMode } from '@/theme/resolve-theme';
import { useTheme, useThemePreferences } from '@/theme/theme-provider';

const MODE_LABELS: Record<ThemeMode, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

export function AppearanceSettingsContent() {
  const { colors, spacing, radius, isDark } = useTheme();
  const { mode, oled, setMode, setOled } = useThemePreferences();

  return (
    <ScrollView
      contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xl * 2 }}
      bounces
      overScrollMode="always"
    >
      <SettingsGroup label="Theme" insetDividers={false}>
        <View style={{ padding: spacing.md, gap: spacing.sm }}>
          <AppText variant="body" color={colors.onSurface}>
            Color scheme
          </AppText>
          <View style={{ flexDirection: 'row', gap: 2 }}>
            {THEME_MODES.map((option, index) => {
              const active = option === mode;
              const isFirst = index === 0;
              const isLast = index === THEME_MODES.length - 1;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active, checked: active }}
                  onPress={() => setMode(option)}
                  style={{
                    flex: 1,
                    minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderTopLeftRadius: active || isFirst ? radius.pill : radius.xs,
                    borderBottomLeftRadius: active || isFirst ? radius.pill : radius.xs,
                    borderTopRightRadius: active || isLast ? radius.pill : radius.xs,
                    borderBottomRightRadius: active || isLast ? radius.pill : radius.xs,
                    backgroundColor: active
                      ? colors.primary
                      : (colors.surfaceContainerHigh ?? colors.surfaceVariant ?? '#222'),
                  }}
                >
                  <AppText
                    variant="label"
                    color={active ? (colors.onPrimary ?? '#fff') : (colors.onSurfaceVariant ?? colors.onSurface)}
                  >
                    {MODE_LABELS[option]}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ paddingHorizontal: spacing.md }}>
          <SettingSwitch
            label="True-black OLED dark mode"
            subtitle={
              isDark
                ? 'Uses pure black backgrounds with stepped dark surfaces'
                : 'Applies automatically whenever dark mode is active'
            }
            value={oled}
            onValueChange={setOled}
          />
        </View>
      </SettingsGroup>
    </ScrollView>
  );
}
