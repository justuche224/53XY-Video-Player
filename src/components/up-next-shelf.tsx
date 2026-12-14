import { memo, type JSX } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from './app-text';
import { PressableScale } from './pressable-scale';
import { ProgressBar } from './progress-bar';
import { VideoThumbnail } from './video-thumbnail';
import { formatEpisodeLabel } from '@/library/episode-label';
import { parseEpisode } from '@/library/parse-episode';
import type { UpNextItem } from '@/library/up-next';
import { formatTime } from '@/player/format-time';
import { RADIUS } from '@/theme/resolve-theme';
import { useTheme } from '@/theme/theme-provider';

export const UpNextShelf = memo(function UpNextShelf({
  items,
  onPlay,
  onLongPress,
}: {
  items: UpNextItem[];
  onPlay: (item: UpNextItem) => void;
  onLongPress?: (item: UpNextItem) => void;
}): JSX.Element | null {
  const { colors, spacing } = useTheme();
  if (items.length === 0) return null;

  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="title" accessibilityRole="header" style={{ marginHorizontal: spacing.lg }}>
        Up next
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
        {items.map((item) => {
          const { video, group, kind, percent, isNew } = item;
          const { season, episode } = parseEpisode(video.filename);
          const label = formatEpisodeLabel(season, episode);
          const remainingMs = video.durationMs ? video.durationMs * (1 - Math.min(percent, 1)) : 0;
          const time =
            kind === 'continue' && remainingMs > 0
              ? `${formatTime(remainingMs / 1000)} left`
              : video.durationMs
                ? formatTime(video.durationMs / 1000)
                : '';
          const meta = [label, time].filter(Boolean).join(' · ');

          return (
            <PressableScale
              key={group.key}
              accessibilityRole="button"
              onPress={() => onPlay(item)}
              onLongPress={onLongPress ? () => onLongPress(item) : undefined}
              style={[styles.card, { gap: spacing.xs }]}>
              <View style={styles.thumbnail}>
                <VideoThumbnail video={video} style={StyleSheet.absoluteFill} />
                {isNew ? (
                  <View
                    style={[
                      styles.badge,
                      {
                        top: spacing.sm,
                        left: spacing.sm,
                        paddingHorizontal: spacing.sm,
                        paddingVertical: spacing.xs,
                        backgroundColor: colors.primary,
                      },
                    ]}>
                    <AppText variant="label" color={colors.onPrimary}>
                      NEW
                    </AppText>
                  </View>
                ) : null}
                {kind === 'continue' ? (
                  <View style={styles.progress}>
                    <ProgressBar percent={percent} tone="artwork" />
                  </View>
                ) : null}
              </View>
              <AppText variant="title" numberOfLines={1}>
                {group.title}
              </AppText>
              {meta ? (
                <AppText variant="label" color={colors.onSurfaceVariant ?? colors.onSurface}>
                  {meta}
                </AppText>
              ) : null}
            </PressableScale>
          );
        })}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { width: 160, borderRadius: RADIUS.md },
  thumbnail: { aspectRatio: 16 / 9, borderRadius: RADIUS.md, overflow: 'hidden' },
  badge: { position: 'absolute', borderRadius: RADIUS.pill },
  progress: { position: 'absolute', bottom: 0, left: 0, right: 0 },
});
