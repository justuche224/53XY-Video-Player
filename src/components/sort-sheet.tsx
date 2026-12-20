import { Pressable, StyleSheet, View } from 'react-native';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';
import { ExpressiveSheet } from './expressive-sheet';
import { DEFAULT_DIR, SORT_KEYS, SORT_LABELS, type SortDir, type SortKey } from '@/library/sort-groups';
import { useTheme } from '@/theme/theme-provider';

export function SortSheet({
  visible,
  sortKey,
  sortDir,
  onSelect,
  onClose,
}: {
  visible: boolean;
  sortKey: SortKey;
  sortDir: SortDir;
  onSelect: (key: SortKey, dir: SortDir) => void;
  onClose: () => void;
}) {
  const { colors, radius, spacing } = useTheme();

  // Tapping the active key flips direction; tapping another selects its default. Closes either way.
  const choose = (k: SortKey) => {
    const dir: SortDir = k === sortKey ? (sortDir === 'asc' ? 'desc' : 'asc') : DEFAULT_DIR[k];
    onSelect(k, dir);
    onClose();
  };

  return (
    <ExpressiveSheet visible={visible} onDismiss={onClose} contentStyle={{ paddingHorizontal: spacing.lg }}>
      <AppText variant="headline" style={{ marginBottom: spacing.md }}>
        Sort by
      </AppText>
      <View style={{ gap: 2 }}>
        {SORT_KEYS.map((k) => {
          const active = k === sortKey;
          return (
            <Pressable
              key={k}
              onPress={() => choose(k)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, checked: active }}
              style={[
                styles.row,
                {
                  paddingHorizontal: spacing.md,
                  borderRadius: active ? radius.pill : radius.md,
                  backgroundColor: active
                    ? (colors.secondaryContainer ?? colors.primaryContainer ?? 'transparent')
                    : 'transparent',
                },
              ]}>
              <AppText
                variant={active ? 'title' : 'body'}
                color={
                  active
                    ? (colors.onSecondaryContainer ?? colors.primary)
                    : colors.onSurface
                }>
                {SORT_LABELS[k]}
              </AppText>
              {active ? (
                <AppIcon
                  name={sortDir === 'asc' ? 'keyboard_arrow_up' : 'keyboard_arrow_down'}
                  size={20}
                  weight="bold"
                  color={colors.onSecondaryContainer ?? colors.primary}
                />
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </ExpressiveSheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingVertical: 12,
  },
});
