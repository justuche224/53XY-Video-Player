import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { AppText } from './app-text';
import { ExpressiveSheet } from './expressive-sheet';
import { IconButton } from './icon-button';
import { PillButton } from './pill-button';
import { useTheme } from '@/theme/theme-provider';

export function EditGroupSheet({
  visible,
  defaultName = '',
  onClose,
  onSubmit,
}: {
  visible: boolean;
  defaultName?: string;
  onClose: () => void;
  onSubmit: (newName: string | null) => void;
}) {
  const { colors, radius, spacing } = useTheme();
  const [name, setName] = useState(defaultName);

  useEffect(() => {
    if (visible) setName(defaultName);
  }, [visible, defaultName]);

  const handleSave = () => {
    const trimmed = name.trim();
    onSubmit(trimmed || null);
    onClose();
  };

  const handleReset = () => {
    onSubmit(null); // passing null clears the manual group override
    onClose();
  };

  return (
    <ExpressiveSheet
      visible={visible}
      onDismiss={onClose}
      avoidKeyboard
      contentStyle={{ paddingHorizontal: spacing.lg }}>
      <View style={styles.header}>
        <AppText variant="headline" style={{ flex: 1 }}>Move to Group</AppText>
        <IconButton name="close" accessibilityLabel="Close" onPress={onClose} />
      </View>

      <AppText variant="body" style={{ color: colors.onSurfaceVariant, marginBottom: spacing.md }}>
        Enter a custom group name for the selected videos.
      </AppText>

      <TextInput
        style={[
          styles.input,
          {
            color: colors.onSurface,
            borderColor: colors.outline,
            borderRadius: radius.md,
            marginBottom: spacing.lg,
          },
        ]}
        placeholder="Custom Group Name..."
        placeholderTextColor={colors.onSurfaceVariant}
        value={name}
        onChangeText={setName}
        autoFocus
        onSubmitEditing={handleSave}
      />

      <View style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' }}>
        <PillButton label="Reset to Default" onPress={handleReset} tone="tonal" />
        <PillButton label="Save" onPress={handleSave} tone="filled" />
      </View>
    </ExpressiveSheet>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  input: {
    borderWidth: 1,
    padding: 12,
    fontSize: 16,
  },
});
