import { Modal, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from './app-text';
import { adaptiveSheetStyle } from './constrained-container';
import { DEFAULT_DIR, SORT_KEYS, SORT_LABELS, type SortDir, type SortKey } from '@/library/sort-groups';
import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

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
  const { widthClass } = useLayout();
  const insets = useSafeAreaInsets();

  // Tapping the active key flips direction; tapping another selects its default. Closes either way.
  const choose = (k: SortKey) => {
    const dir: SortDir = k === sortKey ? (sortDir === 'asc' ? 'desc' : 'asc') : DEFAULT_DIR[k];
    onSelect(k, dir);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.sheet,
            adaptiveSheetStyle(widthClass !== 'compact'),
            {
              backgroundColor: colors.surfaceContainerLow ?? colors.surface ?? '#1b1b1b',
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              padding: spacing.lg,
              paddingBottom: spacing.lg + insets.bottom,
            },
          ]}
          onPress={() => {}}>
          <AppText variant="headline" style={{ marginBottom: spacing.md }}>
            Sort by
          </AppText>
          {SORT_KEYS.map((k) => {
            const active = k === sortKey;
            return (
              <Pressable key={k} onPress={() => choose(k)} style={styles.row}>
                <AppText variant={active ? 'title' : 'body'} color={active ? colors.primary : colors.onSurface}>
                  {SORT_LABELS[k]}
                </AppText>
                {active ? (
                  <AppText variant="title" color={colors.primary}>
                    {sortDir === 'asc' ? '↑' : '↓'}
                  </AppText>
                ) : null}
              </Pressable>
            );
          })}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { width: '100%' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
});
