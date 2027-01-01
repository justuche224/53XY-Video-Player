import { StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

import { useTheme } from '@/theme/theme-provider';
import { ON_ARTWORK } from '@/theme/resolve-theme';
import { PlayerPressableScale } from './player-pressable-scale';

/** Takes the place of the play button when a video can't be played. */
export function PlaybackErrorCard({
  reason,
  onRetry,
  onPlayNext,
}: {
  reason: string;
  onRetry: () => void;
  /** Omit when nothing follows this video. */
  onPlayNext?: () => void;
}) {
  const { spacing, radius } = useTheme();
  const primary = [styles.button, styles.primary, { borderRadius: radius.pill }];

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.card,
        { borderRadius: radius.lg, padding: spacing.md, marginHorizontal: spacing.lg },
      ]}>
      <View style={styles.message}>
        <MaterialIcons name="error-outline" size={24} color={ON_ARTWORK.primary} />
        <View style={styles.text}>
          <Text style={styles.title}>{"Can't play this video"}</Text>
          <Text style={styles.reason}>{reason}</Text>
        </View>
      </View>
      <View style={[styles.buttons, { gap: spacing.sm }]}>
        <PlayerPressableScale onPress={onRetry} style={onPlayNext ? styles.button : primary}>
          <Text style={[styles.label, !onPlayNext && styles.primaryLabel]}>Try again</Text>
        </PlayerPressableScale>
        {onPlayNext && (
          <PlayerPressableScale onPress={onPlayNext} style={primary}>
            <Text style={[styles.label, styles.primaryLabel]}>Play next</Text>
          </PlayerPressableScale>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    minWidth: 280,
    maxWidth: 420,
    gap: 10,
    backgroundColor: 'rgba(30,30,30,0.92)',
  },
  message: {
    flexDirection: 'row',
    gap: 12,
  },
  text: {
    flexShrink: 1,
    gap: 2,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    color: ON_ARTWORK.primary,
  },
  reason: {
    fontSize: 14,
    color: ON_ARTWORK.primary,
    opacity: 0.85,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  button: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  primary: {
    backgroundColor: '#fff',
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: ON_ARTWORK.primary,
  },
  primaryLabel: {
    color: '#000',
  },
});
