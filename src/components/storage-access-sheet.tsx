import { StyleSheet, View } from 'react-native';

import { AppIcon } from '@/components/app-icon';
import { AppText } from '@/components/app-text';
import { ExpressiveDialog } from '@/components/expressive-dialog';
import { PillButton } from '@/components/pill-button';
import { PressableScale } from '@/components/pressable-scale';
import { useTheme } from '@/theme/theme-provider';

export function StorageAccessSheet({
  onGrant,
  onClose,
}: {
  onGrant: () => void;
  onClose: () => void;
}) {
  const { colors, spacing } = useTheme();

  return (
    <ExpressiveDialog
      visible
      onDismiss={onClose}
      maxWidth={440}
      contentStyle={{ gap: spacing.md }}>
      <AppIcon name="folder_open" size={28} color={colors.primary ?? '#90caf9'} />
      <AppText variant="headline" color={colors.onSurface}>
        Allow access to subtitle files
      </AppText>
      <AppText variant="body" color={colors.onSurfaceVariant}>
        Android treats subtitle files as non-media files, so 53XY needs All files access to
        read the .srt sitting next to your video. It is used only to read subtitle files.
      </AppText>
      <View style={[styles.actions, { gap: spacing.sm, marginTop: spacing.xs }]}>
        <PressableScale onPress={onClose} style={[styles.action, { paddingHorizontal: spacing.md }]}>
          <AppText variant="label" color={colors.onSurfaceVariant}>
            Not now
          </AppText>
        </PressableScale>
        <PillButton label="Open settings" onPress={onGrant} tone="filled" />
      </View>
    </ExpressiveDialog>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center' },
  action: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
});
