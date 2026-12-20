import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from './app-text';
import { adaptiveSheetStyle } from './constrained-container';
import { msToParts, partsToMs, type LengthUnit } from '@/library/filter-videos';
import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

const UNITS: { key: LengthUnit; label: string }[] = [
  { key: 'sec', label: 'sec' },
  { key: 'min', label: 'min' },
  { key: 'hr', label: 'hr' },
];

export function CustomLengthDialog({
  visible,
  initialMs,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  initialMs: number | null;
  onCancel: () => void;
  onConfirm: (ms: number) => void;
}) {
  const { colors, radius, spacing } = useTheme();
  const { widthClass } = useLayout();
  const [text, setText] = useState('');
  const [unit, setUnit] = useState<LengthUnit>('min');

  // Prefill from the current value each time the dialog opens.
  useEffect(() => {
    if (!visible) return;
    if (initialMs != null) {
      const parts = msToParts(initialMs);
      setText(String(parts.value));
      setUnit(parts.unit);
    } else {
      setText('');
      setUnit('min');
    }
  }, [visible, initialMs]);

  const num = Number(text);
  const valid = text.trim() !== '' && Number.isFinite(num) && num > 0;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <Pressable style={styles.backdrop} onPress={onCancel}>
          <Pressable
            style={[
              styles.card,
              adaptiveSheetStyle(widthClass !== 'compact', 420),
              {
                backgroundColor: colors.surfaceContainerHigh ?? colors.surface ?? '#1b1b1b',
                borderRadius: radius.xl,
                padding: spacing.lg,
              },
            ]}
            onPress={() => {}}>
            <AppText variant="headline" style={{ marginBottom: spacing.lg }}>
              Custom length
            </AppText>
            <TextInput
              value={text}
              onChangeText={setText}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={colors.onSurfaceVariant ?? '#888'}
              style={[
                styles.input,
                { color: colors.onSurface, borderColor: colors.outline ?? '#555', borderRadius: radius.md },
              ]}
            />
            <View style={styles.unitRow}>
              {UNITS.map((u) => {
                const active = u.key === unit;
                return (
                  <Pressable
                    key={u.key}
                    onPress={() => setUnit(u.key)}
                    style={[
                      styles.unitChip,
                      {
                        borderRadius: radius.pill,
                        backgroundColor: active
                          ? colors.primary
                          : (colors.surfaceContainerHighest ?? colors.surfaceVariant ?? '#222'),
                      },
                    ]}>
                    <AppText variant="label" color={active ? (colors.onPrimary ?? '#fff') : colors.onSurface}>
                      {u.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.actions}>
              <Pressable onPress={onCancel} style={styles.action}>
                <AppText variant="label" color={colors.onSurfaceVariant ?? '#aaa'}>
                  Cancel
                </AppText>
              </Pressable>
              <Pressable
                disabled={!valid}
                onPress={() => onConfirm(partsToMs(num, unit))}
                style={styles.action}>
                <AppText variant="label" color={valid ? colors.primary : (colors.outline ?? '#555')}>
                  Set
                </AppText>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 360 },
  input: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  unitRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  unitChip: { paddingHorizontal: 16, paddingVertical: 8 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 20 },
  action: { paddingHorizontal: 16, paddingVertical: 8 },
});
