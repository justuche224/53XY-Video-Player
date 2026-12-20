import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from './app-text';
import { ExpressiveDialog } from './expressive-dialog';
import { PillButton } from './pill-button';
import { msToParts, partsToMs, type LengthUnit } from '@/library/filter-videos';
import { useTheme } from '@/theme/theme-provider';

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
    <ExpressiveDialog visible={visible} onDismiss={onCancel} avoidKeyboard>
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
        {UNITS.map((u, idx) => {
          const active = u.key === unit;
          const isFirst = idx === 0;
          const isLast = idx === UNITS.length - 1;
          return (
            <Pressable
              key={u.key}
              onPress={() => setUnit(u.key)}
              style={[
                styles.unitChip,
                {
                  borderTopLeftRadius: active || isFirst ? radius.pill : radius.xs,
                  borderBottomLeftRadius: active || isFirst ? radius.pill : radius.xs,
                  borderTopRightRadius: active || isLast ? radius.pill : radius.xs,
                  borderBottomRightRadius: active || isLast ? radius.pill : radius.xs,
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
        <View style={{ opacity: valid ? 1 : 0.4 }}>
          <PillButton
            label="Set"
            onPress={() => {
              if (valid) onConfirm(partsToMs(num, unit));
            }}
            tone="filled"
          />
        </View>
      </View>
    </ExpressiveDialog>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  unitRow: { flexDirection: 'row', gap: 2, marginTop: 12 },
  unitChip: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginTop: 20 },
  action: { paddingHorizontal: 16, paddingVertical: 10 },
});
