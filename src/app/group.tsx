// src/app/group.tsx
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { AppText } from '@/components/app-text';
import { ContextualAppBar, type OverflowAction } from '@/components/contextual-app-bar';
import { EpisodeRow } from '@/components/episode-row';
import { GroupHero } from '@/components/group-hero';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { VideoInfoSheet } from '@/components/video-info-sheet';
import { AddToPlaylistSheet } from '@/components/add-to-playlist-sheet';
import { EditGroupSheet } from '@/components/edit-group-sheet';
import { ShowSheet } from '@/components/player/show-sheet';
import { getHistory } from '@/db/history-repo';
import { getProgressMap, setVideosPlayedState, type ProgressMap } from '@/db/progress-repo';
import { setManualGroup } from '@/db/manual-groups-repo';
import { resolveLastPlayed } from '@/player/resume-last';
import { stashQueue } from '@/player/queue-store';
import { usePlayerPrefs } from '@/player/use-player-prefs';
import { useShowPrefs } from '@/player/use-show-prefs';
import {
  buildSeasonRows,
  type Season,
  type SeasonHeaderRow,
  type SeasonRow,
} from '@/library/group-seasons';
import { useGroups } from '@/library/use-groups';
import { newEpisodeIds } from '@/library/up-next';
import { useLibraryData } from '@/library/library-provider';
import { deleteVideos, shareVideos } from '@/library/media-actions';
import { resolveWatchToggle } from '@/library/watch-toggle';
import type { LibraryVideo } from '@/library/types';
import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

export default function GroupDetailScreen() {
  const { colors, spacing } = useTheme();
  const { twoPaneGroup, width: windowWidth, horizontalPadding } = useLayout();
  const db = useSQLiteContext();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { key, mode } = useLocalSearchParams<{ key: string; mode: 'name' | 'folder' }>();
  const { groups, loading } = useGroups(mode === 'folder' ? 'folder' : 'name');
  const { groups: nameGroups } = useGroups('name');
  const { reload } = useLibraryData();
  const { skipIntroSec } = usePlayerPrefs();
  const [progress, setProgress] = useState<ProgressMap>(new Map());
  const [collapsedSeasons, setCollapsedSeasons] = useState<ReadonlySet<Season>>(new Set());
  const watchUpdateInFlight = useRef(false);
  const [updatingWatchState, setUpdatingWatchState] = useState(false);
  const [resume, setResume] = useState<LibraryVideo | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [infoVideoId, setInfoVideoId] = useState<string | null>(null);
  const [playlistVideoIds, setPlaylistVideoIds] = useState<string[]>([]);
  const [ungroupVideoIds, setUngroupVideoIds] = useState<string[]>([]);

  const [showSheetVisible, setShowSheetVisible] = useState(false);
  const group = useMemo(() => groups.find((g) => g.key === key), [groups, key]);
  const show = group?.kind === 'name' && group.items.length >= 2 ? group : null;
  const showPrefs = useShowPrefs(showSheetVisible ? show?.key ?? null : null);
  const newIds = useMemo(
    () => newEpisodeIds(nameGroups, progress, Date.now()),
    [nameGroups, progress],
  );
  const seasonRows = useMemo(
    () => buildSeasonRows(group?.items ?? [], progress, collapsedSeasons),
    [group?.items, progress, collapsedSeasons],
  );

  useEffect(() => {
    setCollapsedSeasons(new Set());
  }, [key, mode]);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const toggleSeason = useCallback((row: SeasonHeaderRow) => {
    const { season } = row;
    setCollapsedSeasons((previous) => {
      const next = new Set<Season>(previous);
      if (next.has(season)) next.delete(season);
      else next.add(season);
      return next;
    });
    // Collapsing hides the season's episodes; keeping them selected would let
    // bulk actions hit rows the user can no longer see.
    if (!row.collapsed) {
      const hidden = new Set(row.items.map((video) => video.id));
      setSelectedIds((current) => {
        if (![...current].some((id) => hidden.has(id))) return current;
        return new Set([...current].filter((id) => !hidden.has(id)));
      });
    }
  }, []);

  const updateWatchState = useCallback(
    async (ids: string[], markPlayed: boolean) => {
      if (watchUpdateInFlight.current) return false;
      watchUpdateInFlight.current = true;
      setUpdatingWatchState(true);
      try {
        await setVideosPlayedState(db, ids, markPlayed, Date.now());
        const map = await getProgressMap(db);
        if (isMountedRef.current) setProgress(map);
        // Watch state changes what the hero's Continue target resolves to.
        if (group) {
          try {
            const rows = await getHistory(db);
            const byId = new Map(group.items.map((v) => [v.id, v]));
            if (isMountedRef.current) setResume(resolveLastPlayed(rows, byId));
          } catch (e) {
            console.warn('[group] failed to refresh resume target:', e);
          }
        }
        return true;
      } catch {
        if (isMountedRef.current) Alert.alert('Error', 'Could not update watched status.');
        return false;
      } finally {
        watchUpdateInFlight.current = false;
        if (isMountedRef.current) setUpdatingWatchState(false);
      }
    },
    [db, group],
  );

  // Clear selection on back press
  useEffect(() => {
    if (selectedIds.size === 0) return;
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelectedIds(new Set());
      return true; // prevent default
    });
    return () => backHandler.remove();
  }, [selectedIds]);

  // Refetch on focus so progress + the Continue target update after returning
  // from the player. resolveLastPlayed scoped to this group's items gives "most
  // recently played episode of this show" for free.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getProgressMap(db)
        .then((map) => {
          if (!cancelled) setProgress(map);
        })
        .catch(() => {});
      if (!group) {
        return () => {
          cancelled = true;
        };
      }
      const byId = new Map(group.items.map((v) => [v.id, v]));
      getHistory(db)
        .then((rows) => {
          if (!cancelled) setResume(resolveLastPlayed(rows, byId));
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [db, group]),
  );

  const openVideo = useCallback(
    (video: LibraryVideo) => {
      router.push({
        pathname: '/player',
        params: { videoId: video.id, uri: video.uri, title: video.filename, groupKey: key, mode },
      });
    },
    [router, key, mode],
  );

  // Play the selection exactly: 2+ episodes queue as an ad-hoc list that ends
  // after the last one. A single episode keeps group continuation, so the
  // familiar long-press → Play still autoplays through the rest of the show.
  const handlePlay = useCallback(() => {
    // Visual order: in folder mode seasonRows regroups items by season, which
    // can differ from group.items' filename order.
    const selected = seasonRows.flatMap((row) =>
      row.kind === 'episode' && selectedIds.has(row.video.id) ? [row.video] : [],
    );
    const first = selected[0];
    if (!first) return;
    if (selected.length === 1) {
      openVideo(first);
    } else {
      const queueToken = stashQueue(selected.map((v) => v.id));
      router.push({
        pathname: '/player',
        params: {
          videoId: first.id,
          uri: first.uri,
          title: first.filename,
          groupKey: key,
          mode,
          queueToken,
        },
      });
    }
    setSelectedIds(new Set());
  }, [seasonRows, selectedIds, openVideo, router, key, mode]);

  const watchToggle = resolveWatchToggle(Array.from(selectedIds), progress);

  const listExtraData = useMemo(
    () => ({ selectedIds, progress, updatingWatchState, newIds }),
    [selectedIds, progress, updatingWatchState, newIds],
  );

  const renderItem = useCallback(
    ({ item: row }: { item: SeasonRow }) => {
      if (row.kind === 'header') {
        return (
          <View style={[styles.seasonHeader, { gap: spacing.sm, paddingVertical: spacing.sm }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: !row.collapsed }}
              onPress={() => toggleSeason(row)}
              style={[styles.seasonDisclosure, { gap: spacing.sm }]}
            >
              <Ionicons
                name={row.collapsed ? 'chevron-forward' : 'chevron-down'}
                size={18}
                color={colors.onSurfaceVariant}
              />
              <View style={styles.seasonLabel}>
                <AppText variant="title">{row.label}</AppText>
                <AppText variant="meta" color={colors.onSurfaceVariant}>
                  {row.watchedCount} / {row.totalCount} watched
                </AppText>
              </View>
            </Pressable>
            <IconButton
              name={row.allWatched ? 'checkmark-done-circle' : 'checkmark-done-circle-outline'}
              accessibilityLabel={`Mark ${row.label} ${row.allWatched ? 'unwatched' : 'watched'}`}
              disabled={updatingWatchState}
              onPress={() => void updateWatchState(row.items.map((video) => video.id), !row.allWatched)}
            />
          </View>
        );
      }

      const item = row.video;
      const isSelectionMode = selectedIds.size > 0;
      const selected = selectedIds.has(item.id);

      const handlePress = () => {
        if (isSelectionMode) {
          const next = new Set(selectedIds);
          if (next.has(item.id)) next.delete(item.id);
          else next.add(item.id);
          setSelectedIds(next);
        } else {
          openVideo(item);
        }
      };

      const handleLongPress = () => {
        const next = new Set(selectedIds);
        if (next.has(item.id)) next.delete(item.id);
        else next.add(item.id);
        setSelectedIds(next);
      };

      return (
        <EpisodeRow
          video={item}
          isNew={newIds.has(item.id)}
          percent={progress.get(item.id)?.percent ?? 0}
          watched={progress.get(item.id)?.completed ?? false}
          onPress={handlePress}
          onLongPress={handleLongPress}
          selected={selected}
        />
      );
    },
    [colors, spacing, updatingWatchState, toggleSeason, updateWatchState, selectedIds, progress, newIds, openVideo],
  );

  const sidebarWidth = Math.min(360, Math.round(windowWidth * 0.36));

  const episodeList = (
    <FlashList<SeasonRow>
      data={seasonRows}
      keyExtractor={(row) => row.key}
      getItemType={(r) => r.kind}
      extraData={listExtraData}
      renderItem={renderItem}
      ListHeaderComponent={
        !twoPaneGroup && group ? (
          <View style={[styles.bleed, { marginHorizontal: -horizontalPadding, marginBottom: spacing.md }]}>
            <GroupHero group={group} resume={resume} onContinue={openVideo} />
          </View>
        ) : null
      }
      ListEmptyComponent={
        loading ? null : (
          <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xl * 2, gap: spacing.sm }}>
            <Ionicons name="film-outline" size={56} color={colors.surfaceVariant ?? '#444'} />
            <AppText variant="headline">No videos in this group</AppText>
          </View>
        )
      }
      contentContainerStyle={{
        paddingHorizontal: horizontalPadding,
        paddingTop: twoPaneGroup ? insets.top + spacing.lg : 0,
        paddingBottom: spacing.xl + insets.bottom,
      }}
      bounces={true}
      overScrollMode="always"
    />
  );

  return (
    <Screen edges={['left', 'right']}>
      {twoPaneGroup ? (
        <View style={styles.splitRoot}>
          {group ? (
            <View style={{ width: sidebarWidth }}>
              <GroupHero group={group} resume={resume} onContinue={openVideo} variant="sidebar" />
            </View>
          ) : null}
          <View style={styles.splitList}>{episodeList}</View>
        </View>
      ) : (
        episodeList
      )}

      {/* Floating controls use artwork chips on both the banner and the page. */}
      {selectedIds.size === 0 ? (
        <>
          <View style={[styles.floatingControl, { top: insets.top + spacing.sm, left: spacing.lg }]}>
            <IconButton name="arrow-back" tone="artwork" onPress={() => router.back()} accessibilityLabel="Go back" />
          </View>
          {show && (
            <View style={[styles.floatingControl, { top: insets.top + spacing.sm, right: spacing.lg }]}>
              <IconButton
                family="material"
                name="live-tv"
                tone="artwork"
                onPress={() => setShowSheetVisible(true)}
                accessibilityLabel="Show settings"
              />
            </View>
          )}
        </>
      ) : (
        <ContextualAppBar
          selectedCount={selectedIds.size}
          onClearSelection={() => setSelectedIds(new Set())}
          onPlay={handlePlay}
          onShare={() => {
            // Asset ids are already MediaStore content:// uris on Android.
            const ids = group?.items.filter((v) => selectedIds.has(v.id)).map((v) => v.id) ?? [];
            shareVideos(ids);
          }}
          onDelete={() => {
            const ids = Array.from(selectedIds);
            deleteVideos(ids, () => {
              setSelectedIds(new Set());
              reload();
            });
          }}
          overflowActions={[
            ...(selectedIds.size === 1
              ? ([
                  {
                    icon: 'information-circle-outline',
                    label: 'View info',
                    onPress: () => setInfoVideoId(Array.from(selectedIds)[0]),
                  },
                ] satisfies OverflowAction[])
              : []),
            {
              icon: watchToggle.markPlayed ? 'checkmark-done-circle-outline' : 'ellipse-outline',
              label: watchToggle.label,
              onPress: async () => {
                if (await updateWatchState(Array.from(selectedIds), watchToggle.markPlayed)) {
                  setSelectedIds((current) => current === selectedIds ? new Set() : current);
                }
              },
            },
            {
              icon: 'list-outline',
              label: 'Add to playlist',
              onPress: () => {
                if (selectedIds.size > 0) setPlaylistVideoIds(Array.from(selectedIds));
              },
            },
            {
              icon: 'folder-open-outline',
              label: 'Move to group',
              onPress: () => {
                if (selectedIds.size > 0) setUngroupVideoIds(Array.from(selectedIds));
              },
            },
          ]}
        />
      )}

      {showSheetVisible && show && showPrefs.loadedKey === show.key && (
        <ShowSheet
          showTitle={show.title}
          prefs={showPrefs.prefs}
          globalIntroSec={skipIntroSec}
          labels={{ audio: null, subtitle: null, displayMode: null }}
          onPatch={showPrefs.patch}
          onReset={showPrefs.clearAll}
          onClose={() => setShowSheetVisible(false)}
        />
      )}

      <VideoInfoSheet
        video={group?.items.find(v => v.id === infoVideoId) ?? null}
        visible={infoVideoId !== null}
        onClose={() => setInfoVideoId(null)}
      />
      <AddToPlaylistSheet
        videoIds={playlistVideoIds}
        visible={playlistVideoIds.length > 0}
        onClose={() => {
          setPlaylistVideoIds([]);
          setSelectedIds(new Set());
        }}
      />
      <EditGroupSheet
        visible={ungroupVideoIds.length > 0}
        defaultName={group?.title}
        onClose={() => {
          setUngroupVideoIds([]);
          setSelectedIds(new Set());
        }}
        onSubmit={async (newName) => {
          await setManualGroup(db, ungroupVideoIds, newName);
          reload();
          // We don't automatically go back here, since they might just be moving one file
          // but if they moved the last file, the list will be empty and that's fine.
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  splitRoot: { flex: 1, flexDirection: 'row' },
  splitList: { flex: 1 },
  bleed: { overflow: 'hidden' },
  floatingControl: { position: 'absolute', zIndex: 10 },
  seasonHeader: { flexDirection: 'row', alignItems: 'center' },
  seasonDisclosure: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  seasonLabel: { flex: 1 },
});
