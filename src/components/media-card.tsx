import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from './app-text';
import { DurationBadge } from './duration-badge';
import { CLEAR, Gradient } from './gradient';
import { PressableScale } from './pressable-scale';
import { ProgressBar } from './progress-bar';
import { WatchedBadge } from './watched-badge';
import { RADIUS } from '@/theme/resolve-theme';
import { useTheme } from '@/theme/theme-provider';

/**
 * Grid card: a tonal container holding an inset poster plus its title and meta.
 *
 * The container is what stops the card reading as a flat box — a
 * `surfaceContainerLow` tile with an M3 level-1 shadow, so it sits above the page
 * rather than being painted on it. The poster carries its own bottom-up scrim so
 * the duration badge and resume bar stay legible over a bright frame.
 */
export function MediaCard({
  thumbnail,
  title,
  meta,
  percent = 0,
  durationMs,
  onPress,
  onLongPress,
  selected = false,
  watched = false,
  badge,
}: {
  thumbnail: ReactNode;
  title: string;
  meta?: string;
  percent?: number;
  durationMs?: number | null;
  onPress?: () => void;
  onLongPress?: () => void;
  selected?: boolean;
  watched?: boolean;
  badge?: string;
}) {
  const { colors, spacing, radius, elevation, shadow } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      onLongPress={onLongPress}
      morph={{ from: RADIUS.lg, to: RADIUS.xl }}
      style={{
        flex: 1,
        margin: spacing.sm,
        padding: spacing.xs + 2,
        borderRadius: radius.lg,
        // elevation(2) rather than (1): on a dark Material You palette
        // surfaceContainerLow sits only a tone or two off `background`, which read
        // as no separation at all on device. The hairline outline does the rest —
        // tonal steps alone are too subtle for a card floating on a dark page.
        backgroundColor: selected ? colors.secondaryContainer : elevation(2),
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: selected ? colors.primary : (colors.outlineVariant ?? 'transparent'),
        // Clips the Android ripple to the rounded corner. It does not clip the
        // shadow: `overflow` bounds descendants, never the element's own box-shadow.
        overflow: 'hidden',
        boxShadow: shadow(1),
      }}>
      <View
        style={[
          styles.poster,
          { borderRadius: radius.md, backgroundColor: colors.surfaceVariant ?? '#222' },
        ]}>
        {thumbnail}
        <Gradient
          style={styles.posterScrim}
          stops={[
            { color: CLEAR, at: '0%' },
            { color: 'rgba(0,0,0,0.55)', at: '100%' },
          ]}
        />
        <DurationBadge ms={durationMs} />
        {watched ? (
          <WatchedBadge />
        ) : badge ? (
          <View
            style={[
              styles.badge,
              {
                top: spacing.sm,
                left: spacing.sm,
                paddingHorizontal: spacing.sm,
                backgroundColor: colors.primaryContainer,
              },
            ]}>
            <AppText variant="label" color={colors.onPrimaryContainer}>
              {badge}
            </AppText>
          </View>
        ) : null}
        {/* The bar's job is "you're partway in" — once watched it would just
            sit full under the check, saying the same thing twice. */}
        {percent > 0 && !watched ? (
          <View style={styles.progress}>
            <ProgressBar percent={percent} tone="artwork" />
          </View>
        ) : null}
        {selected ? (
          <View style={styles.selectedOverlay}>
            <Ionicons name="checkmark-circle" size={24} color={colors.primary} />
          </View>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: spacing.xs, paddingTop: spacing.sm, paddingBottom: spacing.xs, gap: 2 }}>
        <AppText variant="title" numberOfLines={1}>
          {title}
        </AppText>
        {meta ? (
          <AppText variant="meta" color={colors.onSurfaceVariant ?? colors.onSurface}>
            {meta}
          </AppText>
        ) : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  poster: { width: '100%', aspectRatio: 16 / 10, overflow: 'hidden' },
  posterScrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '45%' },
  badge: { position: 'absolute', borderRadius: RADIUS.pill },
  progress: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  selectedOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
