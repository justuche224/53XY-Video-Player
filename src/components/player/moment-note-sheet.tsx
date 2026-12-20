// src/components/player/moment-note-sheet.tsx
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { ExpressiveSheet } from '@/components/expressive-sheet';
import { PillButton } from '@/components/pill-button';
import { PressableScale } from '@/components/pressable-scale';
import { useTheme } from '@/theme/theme-provider';

interface MomentNoteSheetProps {
  /** Seeded from the subtitle line showing at capture; may be ''. */
  initialNote: string;
  onSave: (note: string) => void;
  onClose: () => void;
}

export function MomentNoteSheet({ initialNote, onSave, onClose }: MomentNoteSheetProps) {
  const { colors, spacing, radius } = useTheme();
  const [note, setNote] = useState(initialNote);

  function save() {
    onSave(note);
    onClose();
  }

  return (
    <ExpressiveSheet
      visible
      onDismiss={onClose}
      avoidKeyboard
      contentStyle={{ paddingHorizontal: spacing.lg }}>
      <AppText variant="headline">Note</AppText>

      <TextInput
        value={note}
        onChangeText={setNote}
        autoFocus
        multiline
        placeholder="What happens here?"
        placeholderTextColor={colors.onSurfaceVariant ?? '#999'}
        style={[
          styles.input,
          {
            color: colors.onSurface,
            backgroundColor: colors.surfaceContainerHigh ?? colors.surfaceVariant ?? 'rgba(255,255,255,0.06)',
            borderRadius: radius.md,
            padding: spacing.md,
            marginTop: spacing.md,
          },
        ]}
      />

      <View style={[styles.actions, { marginTop: spacing.lg, gap: spacing.md }]}>
        <PressableScale onPress={onClose} style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
          <AppText variant="label" color={colors.onSurfaceVariant ?? '#999'}>
            Cancel
          </AppText>
        </PressableScale>
        <PillButton label="Save" onPress={save} tone="filled" />
      </View>
    </ExpressiveSheet>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 96,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
});
