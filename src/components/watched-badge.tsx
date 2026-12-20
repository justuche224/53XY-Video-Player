import { StyleSheet, View } from 'react-native';

import { AppIcon } from './app-icon';
import { ON_ARTWORK, RADIUS } from '@/theme/resolve-theme';

/**
 * Corner check drawn on top of a video or group thumbnail once everything inside
 * has been watched. Styled like `DurationBadge` (same dark artwork chip, same
 * corner inset) so the two read as one overlay vocabulary.
 */
export function WatchedBadge() {
  return (
    <View style={styles.badge} accessibilityLabel="Watched">
      <AppIcon name="check_circle" size={16} color={ON_ARTWORK.primary} weight="bold" />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 24,
    height: 24,
    borderRadius: RADIUS.pill,
    backgroundColor: ON_ARTWORK.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
