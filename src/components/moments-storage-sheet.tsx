import { StyleSheet, View } from 'react-native';

import { AppIcon } from '@/components/app-icon';
import { AppText } from '@/components/app-text';
import { ExpressiveDialog } from '@/components/expressive-dialog';
import { PillButton } from '@/components/pill-button';
import { PressableScale } from '@/components/pressable-scale';
import { useTheme } from '@/theme/theme-provider';

export function MomentsStorageSheet({
  onOpenSettings,
  onDismiss,
}: {
  onOpenSettings: () => void;
  onDismiss: () => void;
}) {
  const { colors, spacing } = useTheme();

  return (
    <ExpressiveDialog
      visible
      onDismiss={onDismiss}
      maxWidth={440}
      contentStyle={{ gap: spacing.md }}>
      <AppIcon name="folder_open" size={28} color={colors.primary ?? '#90caf9'} />
      <AppText variant="headline" color={colors.onSurface}>
        Keep this moment safe
      </AppText>
      <AppText variant="body" color={colors.onSurfaceVariant}>
        Moments are being saved inside 53XY, so uninstalling the app or clearing its data will
        delete them. Granting All files access lets them live in 53XY/Moments on internal
        storage instead — still hidden from your gallery.
      </AppText>
      <View style={[styles.actions, { gap: spacing.sm, marginTop: spacing.xs }]}>
        <PressableScale onPress={onDismiss} style={[styles.action, { paddingHorizontal: spacing.md }]}>
          <AppText variant="label" color={colors.onSurfaceVariant}>
            Not now
          </AppText>
        </PressableScale>
        <PillButton label="Open settings" onPress={onOpenSettings} tone="filled" />
      </View>
    </ExpressiveDialog>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center' },
  action: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
});
