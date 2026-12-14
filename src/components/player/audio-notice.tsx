// src/components/player/audio-notice.tsx
import { StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

import { useTheme } from '@/theme/theme-provider';
import { ON_ARTWORK } from '@/theme/resolve-theme';
import { PlayerPressableScale } from './player-pressable-scale';

/**
 * Persistent banner for a video whose audio cannot be played at all. Unlike
 * the toast it stays until dismissed: silence with no explanation reads as a
 * broken player, so the reason has to outlast a glance.
 */
export function AudioNotice({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  const { spacing, radius } = useTheme();
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.container,
        {
          borderRadius: radius.md,
          paddingLeft: spacing.lg,
          paddingRight: spacing.xs,
          paddingVertical: spacing.xs,
          marginHorizontal: spacing.lg,
        },
      ]}>
      <MaterialIcons name="volume-off" size={20} color={ON_ARTWORK.primary} />
      <Text style={styles.label}>{message}</Text>
      <PlayerPressableScale onPress={onDismiss} style={styles.close} accessibilityLabel="Dismiss">
        <MaterialIcons name="close" size={20} color={ON_ARTWORK.primary} />
      </PlayerPressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    maxWidth: 560,
    gap: 10,
    backgroundColor: 'rgba(30,30,30,0.92)',
  },
  label: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '500',
    color: ON_ARTWORK.primary,
  },
  close: {
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
