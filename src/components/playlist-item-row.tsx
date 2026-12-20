import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import { AppIcon } from './app-icon';
import { MediaRow } from './media-row';
import { VideoThumbnail } from './video-thumbnail';
import type { LibraryVideo } from '@/library/types';
import { useTheme } from '@/theme/theme-provider';

export function PlaylistItemRow({
  video,
  percent,
  watched,
  onPress,
  onMoveUp,
  onMoveDown,
  onRemove,
  canMoveUp,
  canMoveDown,
}: {
  video: LibraryVideo;
  percent: number;
  watched?: boolean;
  onPress: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onRemove?: () => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
}) {
  const { colors, icon } = useTheme();
  const swipeableRef = useRef<SwipeableMethods | null>(null);

  // Close swipe state when FlashList recycles this cell for a different video.
  useEffect(() => {
    swipeableRef.current?.close();
  }, [video.id]);

  const handle = (
    <View style={styles.reorder}>
      <Pressable onPress={onMoveUp} disabled={!canMoveUp} hitSlop={6} style={{ opacity: canMoveUp ? 1 : 0.25 }}>
        <AppIcon name="keyboard_arrow_up" size={icon.md} color={colors.onSurfaceVariant ?? colors.onSurface} />
      </Pressable>
      <Pressable onPress={onMoveDown} disabled={!canMoveDown} hitSlop={6} style={{ opacity: canMoveDown ? 1 : 0.25 }}>
        <AppIcon name="keyboard_arrow_down" size={icon.md} color={colors.onSurfaceVariant ?? colors.onSurface} />
      </Pressable>
    </View>
  );

  const row = (
    <MediaRow
      thumbnail={<VideoThumbnail video={video} style={styles.fill} />}
      title={video.filename}
      percent={percent}
      watched={watched}
      durationMs={video.durationMs}
      onPress={onPress}
      transitionVideo={video}
      trailing={handle}
    />
  );

  if (!onRemove) return row;

  return (
    <ReanimatedSwipeable
      ref={swipeableRef}
      overshootRight={false}
      renderRightActions={() => (
        <Pressable
          onPress={() => {
            swipeableRef.current?.close();
            onRemove();
          }}
          style={[styles.remove, { backgroundColor: colors.error ?? '#B00020' }]}>
          <AppIcon name="delete" size={icon.md} color={colors.onError ?? '#fff'} />
        </Pressable>
      )}
    >
      {row}
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  reorder: { alignItems: 'center', justifyContent: 'center' },
  remove: { width: 72, alignItems: 'center', justifyContent: 'center' },
});
