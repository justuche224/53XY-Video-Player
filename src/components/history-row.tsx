import { memo, useEffect, useRef } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import { AppIcon } from './app-icon';
import { MediaRow } from './media-row';
import { VideoThumbnail } from './video-thumbnail';
import type { LibraryVideo } from '@/library/types';
import { useTheme } from '@/theme/theme-provider';

export const HistoryRow = memo(function HistoryRow({
  video,
  percent,
  watched,
  onPress,
  onRemove,
}: {
  video: LibraryVideo;
  percent: number;
  watched?: boolean;
  onPress: () => void;
  onRemove: () => void;
}) {
  const { colors, icon } = useTheme();
  const swipeableRef = useRef<SwipeableMethods | null>(null);

  useEffect(() => {
    swipeableRef.current?.close();
  }, [video.id]);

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
      <MediaRow
        thumbnail={<VideoThumbnail video={video} style={styles.fill} />}
        title={video.filename}
        meta={video.folder}
        percent={percent}
        watched={watched}
        durationMs={video.durationMs}
        onPress={onPress}
        transitionVideo={video}
      />
    </ReanimatedSwipeable>
  );
});

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  remove: { width: 72, alignItems: 'center', justifyContent: 'center' },
});
