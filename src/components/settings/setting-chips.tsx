import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { useTheme } from '@/theme/theme-provider';

/** A labelled, connected row of single-choice chips, with an optional trailing "custom" chip. */
export function SettingChips<T extends string | number>({
  label,
  options,
  selected,
  formatOption,
  onSelect,
  custom,
}: {
  label: string;
  options: readonly T[];
  selected: T | null;
  formatOption: (option: T) => string;
  onSelect: (option: T) => void;
  custom?: { label: string; selected: boolean; onPress: () => void };
}) {
  const { colors, spacing, radius } = useTheme();
  const count = options.length + (custom ? 1 : 0);

  function chip(key: string | number, text: string, active: boolean, index: number, onPress: () => void) {
    const isFirst = index === 0;
    const isLast = index === count - 1;
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        onPress={onPress}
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
            ? (colors.primary ?? '#90caf9')
            : (colors.surfaceContainerHigh ?? colors.surfaceVariant ?? '#222'),
        }}>
        <AppText
          variant="label"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{
            color: active
              ? (colors.onPrimary ?? '#000')
              : (colors.onSurfaceVariant ?? '#aaa'),
          }}>
          {text}
        </AppText>
      </Pressable>
    );
  }

  return (
    <View style={{ padding: spacing.md, gap: spacing.sm }}>
      <AppText variant="body" style={{ color: colors.onSurface }}>{label}</AppText>
      <View style={{ flexDirection: 'row', gap: 2 }}>
        {options.map((option, index) =>
          chip(option, formatOption(option), selected === option, index, () => onSelect(option)))}
        {custom && chip('__custom__', custom.label, custom.selected, options.length, custom.onPress)}
      </View>
    </View>
  );
}
