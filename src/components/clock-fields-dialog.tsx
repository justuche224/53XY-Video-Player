import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from './app-text';
import { ExpressiveDialog } from './expressive-dialog';
import { PillButton } from './pill-button';
import { clockPartsToSec, secToClockParts } from '@/player/format-time';
import { useTheme } from '@/theme/theme-provider';

export interface ClockField {
  label: string;
  initialSec: number | null;
}

/**
 * Minutes-and-seconds entry for one or two times. Two number-pad boxes per field,
 * because Android's number keypad has no colon.
 */
export function ClockFieldsDialog({
  visible,
  title,
  fields,
  isValid,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  fields: ClockField[];
  isValid: (values: (number | null)[]) => boolean;
  onCancel: () => void;
  onConfirm: (values: number[]) => void;
}) {
  const { colors, radius, spacing } = useTheme();
  const [minutes, setMinutes] = useState<string[]>([]);
  const [seconds, setSeconds] = useState<string[]>([]);

  // Re-seed from the initial values each time the dialog opens.
  useEffect(() => {
    if (!visible) return;
    const parts = fields.map(({ initialSec }) =>
      initialSec === null ? { minutes: '', seconds: '' } : secToClockParts(initialSec));
    setMinutes(parts.map((part) => part.minutes));
    setSeconds(parts.map((part) => part.seconds));
    // Only on open: later prop identity changes must not wipe what was typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const values = fields.map((_, i) => clockPartsToSec(minutes[i] ?? '', seconds[i] ?? ''));
  const valid = isValid(values);

  const update = (setter: typeof setMinutes, index: number) => (text: string) =>
    setter((prev) => prev.map((value, i) => (i === index ? text : value)));

  const inputStyle = [
    styles.input,
    { color: colors.onSurface, borderColor: colors.outline ?? '#555', borderRadius: radius.md },
  ];

  return (
    <ExpressiveDialog visible={visible} onDismiss={onCancel} avoidKeyboard>
      <AppText variant="headline" style={{ marginBottom: spacing.lg }}>
        {title}
      </AppText>
      <View style={{ gap: spacing.md }}>
        {fields.map(({ label }, i) => (
          <View key={label} style={{ gap: spacing.xs }}>
            <AppText variant="label" color={colors.onSurfaceVariant ?? '#aaa'}>{label}</AppText>
            <View style={styles.row}>
              <TextInput
                accessibilityLabel={`${label} minutes`}
                value={minutes[i] ?? ''}
                onChangeText={update(setMinutes, i)}
                keyboardType="number-pad"
                disableFullscreenUI
                placeholder="m"
                placeholderTextColor={colors.onSurfaceVariant ?? '#888'}
                style={inputStyle}
              />
              <AppText variant="headline">:</AppText>
              <TextInput
                accessibilityLabel={`${label} seconds`}
                value={seconds[i] ?? ''}
                onChangeText={update(setSeconds, i)}
                keyboardType="number-pad"
                disableFullscreenUI
                maxLength={2}
                placeholder="ss"
                placeholderTextColor={colors.onSurfaceVariant ?? '#888'}
                style={inputStyle}
              />
            </View>
          </View>
        ))}
      </View>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={onCancel} style={styles.action}>
          <AppText variant="label" color={colors.onSurfaceVariant ?? '#aaa'}>
            Cancel
          </AppText>
        </Pressable>
        <View style={{ opacity: valid ? 1 : 0.4 }}>
          <PillButton
            label="Set"
            onPress={() => {
              if (!valid) return;
              onConfirm(values.map((value) => value ?? 0));
            }}
            tone="filled"
          />
        </View>
      </View>
    </ExpressiveDialog>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginTop: 20 },
  action: { paddingHorizontal: 16, paddingVertical: 10 },
});
