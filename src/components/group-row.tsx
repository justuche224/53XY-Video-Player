import { memo } from 'react';
import { StyleSheet } from 'react-native';
import { AppIcon } from './app-icon';
import { MediaRow } from './media-row';
import { ThumbnailCollage } from './thumbnail-collage';
import type { Group } from '@/library/types';
import { useTheme } from '@/theme/theme-provider';

export const GroupRow = memo(function GroupRow({
  group,
  percent,
  onPress,
  onLongPress,
  selected,
  watched,
  newCount = 0,
}: {
  group: Group;
  percent: number;
  onPress?: () => void;
  onLongPress?: () => void;
  selected?: boolean;
  watched?: boolean;
  newCount?: number;
}) {
  const { colors, icon } = useTheme();
  const totalMs = group.items.reduce((acc, v) => acc + (v.durationMs ?? 0), 0);
  return (
    <MediaRow
      thumbnail={<ThumbnailCollage videos={group.items} style={styles.fill} />}
      title={group.title}
      titleLines={1}
      meta={`${group.count} video${group.count === 1 ? '' : 's'}`}
      percent={percent}
      durationMs={totalMs}
      onPress={onPress}
      onLongPress={onLongPress}
      selected={selected}
      watched={watched}
      badge={newCount > 0 ? `${newCount} new` : undefined}
      transitionVideo={group.count === 1 ? group.items[0] : undefined}
      trailing={selected ? undefined : <AppIcon name="chevron_right" size={icon.md} color={colors.onSurfaceVariant ?? colors.onSurface} />}
    />
  );
});

const styles = StyleSheet.create({ fill: { width: '100%', height: '100%' } });
