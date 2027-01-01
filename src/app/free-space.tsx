import { FlashList } from '@shopify/flash-list';
import { File } from 'expo-file-system';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/app-bar';
import { AppIcon } from '@/components/app-icon';
import { AppText } from '@/components/app-text';
import { ConstrainedContent } from '@/components/constrained-container';
import { IconButton } from '@/components/icon-button';
import { MediaRow } from '@/components/media-row';
import { PillButton } from '@/components/pill-button';
import { Screen } from '@/components/screen';
import { VideoThumbnail } from '@/components/video-thumbnail';
import { getProgressMap } from '@/db/progress-repo';
import { formatEpisodeLabel } from '@/library/episode-label';
import { watchedFiles, type WatchedFile } from '@/library/free-space';
import { useLibraryData } from '@/library/library-provider';
import { deleteVideos } from '@/library/media-actions';
import { parseEpisode } from '@/library/parse-episode';
import { useGroups } from '@/library/use-groups';
import { formatBytes } from '@/moments/restore-moments';
import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

function fileSize(uri: string): number {
  try {
    return new File(uri).size;
  } catch {
    return 0;
  }
}

const totalBytes = (files: WatchedFile[]) => files.reduce((sum, file) => sum + file.bytes, 0);

export default function FreeSpaceScreen() {
  const router = useRouter();
  const db = useSQLiteContext();
  const { colors, spacing } = useTheme();
  const { horizontalPadding } = useLayout();
  const insets = useSafeAreaInsets();
  const { reload } = useLibraryData();
  // Groups, not the raw list: folders the user hid stay hidden here too.
  const { groups } = useGroups('name');
  const [files, setFiles] = useState<WatchedFile[] | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getProgressMap(db)
        .then((progress) => {
          if (cancelled) return;
          setFiles(watchedFiles(groups.flatMap((group) => group.items), progress, fileSize));
        })
        .catch((error) => {
          console.warn('[free-space] could not list watched videos:', error);
          if (!cancelled) setFiles([]);
        });
      return () => {
        cancelled = true;
      };
    }, [db, groups]),
  );

  const chosen = useMemo(
    () => (files ?? []).filter((file) => selectedIds.has(file.video.id)),
    [files, selectedIds],
  );
  const allChosen = files !== null && files.length > 0 && chosen.length === files.length;

  const toggle = useCallback((id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const toggleAll = () => {
    setSelectedIds(allChosen ? new Set() : new Set(files?.map((file) => file.video.id)));
  };

  const onDelete = () => {
    const ids = new Set(chosen.map((file) => file.video.id));
    void deleteVideos([...ids], () => {
      // Drop them right away; the rescan behind reload() takes a moment.
      setFiles((current) => current?.filter((file) => !ids.has(file.video.id)) ?? null);
      setSelectedIds(new Set());
      reload();
    });
  };

  return (
    <Screen style={{ paddingHorizontal: horizontalPadding, paddingTop: spacing.lg }}>
      <ConstrainedContent flex>
        <AppBar
          title="Free up space"
          variant="detail"
          onBack={() => router.back()}
          right={
            files?.length ? (
              <IconButton
                name={allChosen ? 'deselect' : 'select_all'}
                onPress={toggleAll}
                accessibilityLabel={allChosen ? 'Clear selection' : 'Select all'}
              />
            ) : undefined
          }
        />
        {files?.length ? (
          <View style={{ marginBottom: spacing.md, gap: spacing.xs }}>
            <AppText variant="title">
              {`${files.length} watched ${files.length === 1 ? 'video' : 'videos'} · ${formatBytes(totalBytes(files))}`}
            </AppText>
            <AppText variant="meta" color={colors.onSurfaceVariant ?? colors.onSurface}>
              Your watch history and your place in each show are kept.
            </AppText>
          </View>
        ) : null}
        <FlashList
          data={files ?? []}
          extraData={selectedIds}
          keyExtractor={(file) => file.video.id}
          renderItem={({ item: { video, bytes } }) => {
            const { season, episode } = parseEpisode(video.filename);
            return (
              <MediaRow
                thumbnail={<VideoThumbnail video={video} style={styles.fill} />}
                overline={formatEpisodeLabel(season, episode) || undefined}
                title={video.filename}
                meta={bytes > 0 ? formatBytes(bytes) : 'Size unknown'}
                durationMs={video.durationMs}
                onPress={() => toggle(video.id)}
                selected={selectedIds.has(video.id)}
              />
            );
          }}
          contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl * 3 }}
          ListEmptyComponent={
            files === null ? null : (
              <View style={[styles.empty, { paddingVertical: spacing.xl * 2, gap: spacing.sm }]}>
                <AppIcon name="check_circle" size={64} color={colors.onSurfaceVariant ?? '#444'} />
                <AppText variant="headline">Nothing to delete</AppText>
                <AppText variant="body" color={colors.onSurfaceVariant ?? '#888'} style={styles.centered}>
                  Videos you have watched to the end show up here.
                </AppText>
              </View>
            )
          }
        />
        {chosen.length > 0 ? (
          <View style={[styles.footer, { bottom: insets.bottom + spacing.lg }]}>
            <PillButton
              icon="delete"
              label={`Delete ${chosen.length} · ${formatBytes(totalBytes(chosen))}`}
              onPress={onDelete}
            />
          </View>
        ) : null}
      </ConstrainedContent>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  empty: { alignItems: 'center', justifyContent: 'center' },
  centered: { textAlign: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
