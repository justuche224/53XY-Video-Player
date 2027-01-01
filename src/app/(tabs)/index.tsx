// src/app/(tabs)/index.tsx
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, Pressable, RefreshControl, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon } from '@/components/app-icon';
import { AppText } from '@/components/app-text';
import { EpisodeRow } from '@/components/episode-row';
import { GroupCard } from '@/components/group-card';
import { GroupRow } from '@/components/group-row';
import { HomeHeader } from '@/components/home-header';
import { ContextualAppBar, type OverflowAction } from '@/components/contextual-app-bar';
import { VideoInfoSheet } from '@/components/video-info-sheet';
import { HomeHero, HomeHeroPlaceholder, type HeroKind } from '@/components/home-hero';
import { Screen } from '@/components/screen';
import { SectionHeader } from '@/components/section-header';
import { SortSheet } from '@/components/sort-sheet';
import { AddToPlaylistSheet } from '@/components/add-to-playlist-sheet';
import { EditGroupSheet } from '@/components/edit-group-sheet';
import { UpNextShelf } from '@/components/up-next-shelf';
import { getProgressMap, type ProgressMap } from '@/db/progress-repo';
import { getSetting, setSetting } from '@/db/settings-repo';
import { getHistory } from '@/db/history-repo';
import { setManualGroup } from '@/db/manual-groups-repo';
import { HintChip } from '@/components/onboarding/hint-chip';
import { shouldShowHomeHint } from '@/onboarding/coach';
import { SETTING_KEYS } from '@/onboarding/policy';
import { useCoachFlag } from '@/onboarding/use-coach-flag';
import { openAppSettings } from '@/permissions/open-app-settings';
import { useMediaAccess } from '@/permissions/media-access-provider';
import { resolveLastPlayed } from '@/player/resume-last';
import { selectionQueueIds } from '@/player/queue';
import { stashQueue } from '@/player/queue-store';
import { useTabBarClearance } from '@/components/tab-bar';
import { useLayout } from '@/theme/use-layout';
import {
  filterGroupsByWatchState,
  filterVideosByWatchState,
  type WatchFilter,
} from '@/library/filter-groups';
import { searchLibrary } from '@/library/search';
import { sortGroups, SORT_KEYS, type SortDir, type SortKey } from '@/library/sort-groups';
import { useLibrary } from '@/library/use-library';
import { useGroups } from '@/library/use-groups';
import { buildUpNext, newEpisodeIds, type UpNextItem } from '@/library/up-next';
import { deleteVideos, shareVideos } from '@/library/media-actions';
import { resolveWatchToggle } from '@/library/watch-toggle';
import { groupWatched } from '@/library/watch-state';
import { setVideosPlayedState } from '@/db/progress-repo';
import { useLibraryData } from '@/library/library-provider';
import type { Group, LibraryVideo } from '@/library/types';
import { headerSolidThreshold, heroHeight } from '@/theme/layout';
import { MOTION } from '@/theme/motion';
import { useTheme } from '@/theme/theme-provider';

type Mode = 'name' | 'folder';
type Layout = 'grid' | 'list';

const WATCH_FILTERS: { value: WatchFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'unwatched', label: 'Unwatched' },
];

/** Episode rows are not virtualized; nobody scrolls past this many to find one. */
const MAX_EPISODE_RESULTS = 20;

function groupPercent(group: Group, progress: ProgressMap): number {
  // Show the most-recently-watched item's progress on the group. Finished items
  // are excluded — they're represented by the watched check, not the bar.
  let best = 0;
  for (const item of group.items) {
    const p = progress.get(item.id);
    if (p && p.percent > 0 && !p.completed) best = Math.max(best, p.percent);
  }
  return best;
}

/** Newest thing in the library — the hero's subject when nothing is resumable. */
function newestVideo(videos: LibraryVideo[]): LibraryVideo | null {
  let best: LibraryVideo | null = null;
  for (const v of videos) {
    if (!best || (v.modifiedAt ?? 0) > (best.modifiedAt ?? 0)) best = v;
  }
  return best;
}

export default function LibraryScreen() {
  const { colors, radius, spacing, isDark } = useTheme();
  const db = useSQLiteContext();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { gridColumns, isShortLandscape, horizontalPadding } = useLayout();
  const tabBarClearance = useTabBarClearance();
  const [mode, setMode] = useState<Mode>('name');
  const [layout, setLayout] = useState<Layout>('grid');
  const [query, setQuery] = useState('');
  const [watchFilter, setWatchFilter] = useState<WatchFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [sortOpen, setSortOpen] = useState(false);
  const [progress, setProgress] = useState<ProgressMap>(new Map());
  const { status, refreshing, groups } = useLibrary(mode);
  const { groups: nameGroups } = useGroups('name');
  const { videos, groupsWithGone, reload } = useLibraryData();
  const libraryVideos = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const { requestVideoAccess } = useMediaAccess();
  const [resumeTarget, setResumeTarget] = useState<LibraryVideo | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [playlistVideoIds, setPlaylistVideoIds] = useState<string[]>([]);
  const [ungroupVideoIds, setUngroupVideoIds] = useState<string[]>([]);
  const [infoVideoId, setInfoVideoId] = useState<string | null>(null);

  const homeCoach = useCoachFlag(SETTING_KEYS.homeCoach);
  const [visits, setVisits] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getSetting(db, SETTING_KEYS.homeVisits).then((raw) => {
        if (cancelled) return;
        const next = (Number.parseInt(raw ?? '0', 10) || 0) + 1;
        setVisits(next);
        void setSetting(db, SETTING_KEYS.homeVisits, String(next));
      });
      return () => {
        cancelled = true;
      };
    }, [db]),
  );

  const showHint = homeCoach.ready && shouldShowHomeHint(homeCoach.dismissed, visits);

  // Clear selection on back press
  useEffect(() => {
    if (selectedKeys.size === 0) return;
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelectedKeys(new Set());
      return true; // prevent default
    });
    return () => backHandler.remove();
  }, [selectedKeys]);

  // Tab screens stay mounted when you leave them, and expo-status-bar applies the
  // last <StatusBar> still mounted — so Home's forced-light style would follow you
  // to Settings under a light theme. Unmounting it on blur hands control back to
  // the themed root bar.
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  // Header backdrop: 0 = floating over the hero artwork, 1 = over the page. Driven
  // by a single boolean threshold crossing rather than a per-frame scroll handler,
  // so scrolling stays free of JS work.
  const headerProgress = useSharedValue(0);
  const [headerSolid, setHeaderSolid] = useState(false);
  const solidRef = useRef(false);
  const headerHeightRef = useRef(0);
  // Mirrors the ref as state solely for the RefreshControl offset (the ref keeps
  // onScroll from re-rendering; the spinner position needs a render).
  const [headerHeight, setHeaderHeight] = useState(0);
  const hero = heroHeight(windowHeight, insets.top, isShortLandscape);

  // Pull-to-refresh drives the shared background rescan. `pulled` scopes the
  // spinner to explicit pulls so the automatic on-mount scan doesn't show one.
  // `sawRefreshingRef` prevents clearing `pulled` before LibraryProvider's
  // effect has flipped `refreshing` to true (child effects run before parent).
  const [pulled, setPulled] = useState(false);
  const sawRefreshingRef = useRef(false);
  const onRefresh = useCallback(() => {
    sawRefreshingRef.current = false;
    setPulled(true);
    reload();
  }, [reload]);
  useEffect(() => {
    if (!pulled) return;
    if (refreshing) {
      sawRefreshingRef.current = true;
    } else if (sawRefreshingRef.current) {
      sawRefreshingRef.current = false;
      setPulled(false);
    }
  }, [pulled, refreshing]);

  useEffect(() => {
    let cancelled = false;
    getSetting(db, 'mode').then((v) => !cancelled && v === 'folder' && setMode('folder')).catch(() => {});
    getSetting(db, 'layout').then((v) => !cancelled && v === 'list' && setLayout('list')).catch(() => {});
    getSetting(db, 'sort.key')
      .then((v) => {
        if (!cancelled && v && (SORT_KEYS as string[]).includes(v)) setSortKey(v as SortKey);
      })
      .catch(() => {});
    getSetting(db, 'sort.dir').then((v) => !cancelled && v === 'desc' && setSortDir('desc')).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [db]);

  // On focus (e.g. returning from the player), refetch progress so resume bars
  // update, and recompute the hero target from history + the live cache.
  useFocusEffect(
    useCallback(() => {
      if (status !== 'ready') return;
      let cancelled = false;
      getProgressMap(db)
        .then((map) => {
          if (!cancelled) setProgress(map);
        })
        .catch(() => {});
      getHistory(db)
        .then((rows) => {
          if (cancelled) return;
          const byId = new Map(libraryVideos.map((v) => [v.id, v]));
          setResumeTarget(resolveLastPlayed(rows, byId));
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [db, status, libraryVideos]),
  );

  // Group keys differ between name and folder mode, so a selection made in one
  // mode would point at unrelated (or no) groups in the other.
  const onMode = useCallback((v: Mode) => {
    setMode(v);
    setSelectedKeys(new Set());
    setSetting(db, 'mode', v).catch((e) => console.warn('[library] failed to persist setting:', e));
  }, [db]);

  // A new search hides groups; acting on selections the user can no longer
  // see would be surprising, so start fresh.
  useEffect(() => {
    setSelectedKeys(new Set());
  }, [query]);
  const onLayout = useCallback((v: Layout) => { setLayout(v); setSetting(db, 'layout', v).catch((e) => console.warn('[library] failed to persist setting:', e)); }, [db]);

  const onSort = useCallback(
    (key: SortKey, dir: SortDir) => {
      setSortKey(key);
      setSortDir(dir);
      setSetting(db, 'sort.key', key).catch((e) => console.warn('[library] failed to persist setting:', e));
      setSetting(db, 'sort.dir', dir).catch((e) => console.warn('[library] failed to persist setting:', e));
    },
    [db],
  );

  // Deferred so a big library never holds up typing.
  const searchText = useDeferredValue(query);
  const found = useMemo(() => searchLibrary(groups, searchText), [groups, searchText]);
  const visible = useMemo(
    () => sortGroups(
      filterGroupsByWatchState(found.groups, progress, watchFilter),
      { key: sortKey, dir: sortDir },
    ),
    [found, progress, watchFilter, sortKey, sortDir],
  );
  const foundEpisodes = useMemo(
    () => filterVideosByWatchState(found.episodes, progress, watchFilter),
    [found, progress, watchFilter],
  );

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const threshold = headerSolidThreshold(hero, headerHeightRef.current);
      const next = e.nativeEvent.contentOffset.y > threshold;
      if (next === solidRef.current) return;
      solidRef.current = next;
      headerProgress.value = withSpring(next ? 1 : 0, MOTION.defaultEffects);
      setHeaderSolid(next);
    },
    [hero, headerProgress],
  );

  // The hero shows what you were watching; failing that, the newest thing you have.
  const latestVideo = useMemo(() => newestVideo(libraryVideos), [libraryVideos]);
  const resumeVideo = useMemo(
    () => libraryVideos.find((video) => video.id === resumeTarget?.id),
    [libraryVideos, resumeTarget],
  );
  const heroVideo = resumeVideo ?? latestVideo;
  const heroKind: HeroKind = resumeVideo ? 'continue' : 'recent';

  const groupOf = useCallback(
    (video: LibraryVideo) => groups.find((g) => g.items.some((it) => it.id === video.id)),
    [groups],
  );

  // Scanning every group's items is O(library), so it must not run per render.
  const heroGroup = useMemo(
    () => (heroVideo ? groupOf(heroVideo) : undefined),
    [heroVideo, groupOf],
  );

  const newIds = useMemo(
    () => newEpisodeIds(groupsWithGone, progress, Date.now()),
    [groupsWithGone, progress],
  );
  const upNext = useMemo(
    () => buildUpNext(nameGroups, progress, Date.now(), {
      excludeVideoId: heroKind === 'continue' ? heroVideo?.id ?? null : null,
      withGone: groupsWithGone,
    }),
    [nameGroups, groupsWithGone, progress, heroKind, heroVideo?.id],
  );

  const openVideo = useCallback(
    (video: LibraryVideo) => {
      const group = groupOf(video);
      const params =
        group && group.count > 1
          ? { videoId: video.id, uri: video.uri, title: video.filename, groupKey: group.key, mode }
          : { videoId: video.id, uri: video.uri, title: video.filename };
      router.push({ pathname: '/player', params });
    },
    [groupOf, mode, router],
  );

  const openUpNext = useCallback(
    ({ video, group }: UpNextItem) => {
      router.push({
        pathname: '/player',
        params: { videoId: video.id, uri: video.uri, title: video.filename, groupKey: group.key, mode: 'name' },
      });
    },
    [router],
  );

  const openGroup = useCallback((group: Group) => {
    if (group.count === 1) {
      const v = group.items[0];
      router.push({ pathname: '/player', params: { videoId: v.id, uri: v.uri, title: v.filename } });
    } else {
      router.push({ pathname: '/group', params: { key: group.key, mode } });
    }
  }, [router, mode]);

  const renderItem = useCallback(
    ({ item }: { item: Group }) => {
      const isSelectionMode = selectedKeys.size > 0;
      const selected = selectedKeys.has(item.key);
      const newCount = item.items.filter((v) => newIds.has(v.id)).length;

      const handlePress = () => {
        if (isSelectionMode) {
          const next = new Set(selectedKeys);
          if (next.has(item.key)) next.delete(item.key);
          else next.add(item.key);
          setSelectedKeys(next);
        } else {
          openGroup(item);
        }
      };

      const handleLongPress = () => {
        const next = new Set(selectedKeys);
        if (next.has(item.key)) next.delete(item.key);
        else next.add(item.key);
        setSelectedKeys(next);
      };

      return layout === 'grid' ? (
        <GroupCard
          group={item}
          percent={groupPercent(item, progress)}
          onPress={handlePress}
          onLongPress={handleLongPress}
          selected={selected}
          watched={groupWatched(item.items, progress)}
          newCount={newCount}
        />
      ) : (
        <GroupRow
          group={item}
          percent={groupPercent(item, progress)}
          onPress={handlePress}
          onLongPress={handleLongPress}
          selected={selected}
          watched={groupWatched(item.items, progress)}
          newCount={newCount}
        />
      );
    },
    [layout, progress, openGroup, selectedKeys, newIds],
  );

  // Grid cards carry their own 8dp margin, so the gutter is split between the two;
  // rows have none and take the full inset from the container.
  const gutter = layout === 'grid' ? spacing.sm : horizontalPadding;

  // The hero bleeds edge-to-edge by cancelling the list's horizontal padding
  // on just that inner wrapper. The hint chip sits below it, outside that
  // negative-margin wrapper with its own `gutter` margin — inside the wrapper
  // it would inherit the bleed and its rounded corners would run flush to
  // both screen edges. It also renders below the hero rather than above it:
  // the hero is a signature screen element and a tip must not push it down.
  const listHeader = (
    <View>
      <View style={{ marginHorizontal: -gutter }}>
        {status === 'denied' ? (
          <HomeHeroPlaceholder
            message="Media permission denied"
            hint="Enable it in system settings to scan your library."
            action={{ label: 'Open settings', onPress: () => void openAppSettings() }}
          />
        ) : status === 'needs-permission' ? (
          <HomeHeroPlaceholder
            message="53XY needs access to your videos"
            hint="Grant media access so it can scan your library."
            action={{ label: 'Grant access', onPress: () => void requestVideoAccess() }}
          />
        ) : heroVideo ? (
          <HomeHero
            video={heroVideo}
            kind={heroKind}
            percent={progress.get(heroVideo.id)?.percent ?? 0}
            onPlay={() => openVideo(heroVideo)}
            onOpenGroup={
              heroGroup && heroGroup.count > 1 ? () => openGroup(heroGroup) : undefined
            }
          />
        ) : (
          <HomeHeroPlaceholder
            message={refreshing ? 'Scanning your library…' : status === 'ready' ? 'No videos found' : 'Loading…'}
            hint={status === 'ready' && !refreshing ? 'Try adjusting your filters or search query.' : undefined}
          />
        )}
      </View>
      {status === 'ready' && query.trim() === '' && upNext.length > 0 ? (
        <View style={{ marginHorizontal: -gutter }}>
          <UpNextShelf items={upNext} onPlay={openUpNext} />
        </View>
      ) : null}
      {status === 'ready' && groups.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginVertical: spacing.md }}>
          {WATCH_FILTERS.map(({ value, label }) => {
            const selected = value === watchFilter;
            const chipFg = selected
              ? (colors.onSecondaryContainer ?? colors.onPrimary)
              : (colors.onSurfaceVariant ?? colors.onSurface);
            return (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  if (selected) return;
                  setWatchFilter(value);
                  setSelectedKeys(new Set());
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  minHeight: 40,
                  justifyContent: 'center',
                  paddingHorizontal: spacing.md,
                  borderRadius: selected ? radius.pill : radius.sm,
                  backgroundColor: selected
                    ? (colors.secondaryContainer ?? colors.primary)
                    : (colors.surfaceContainerHigh ?? colors.surfaceVariant),
                }}
              >
                {selected ? <AppIcon name="check" size={16} color={chipFg} weight="bold" /> : null}
                <AppText variant="label" color={chipFg}>
                  {label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {showHint ? (
        <View style={{ marginHorizontal: gutter, marginTop: spacing.md }}>
          <HintChip
            icon="touch_app"
            text="Long-press any video to select, share, or move it to another group."
            onDismiss={homeCoach.dismiss}
          />
        </View>
      ) : null}
    </View>
  );

  const episodeResults = foundEpisodes.length > 0 ? (
    <View style={{ marginHorizontal: horizontalPadding - gutter, marginTop: spacing.sm }}>
      <SectionHeader
        title={
          foundEpisodes.length > MAX_EPISODE_RESULTS
            ? `Episodes · first ${MAX_EPISODE_RESULTS} of ${foundEpisodes.length}`
            : 'Episodes'
        }
      />
      {foundEpisodes.slice(0, MAX_EPISODE_RESULTS).map((video) => (
        <EpisodeRow
          key={video.id}
          video={video}
          percent={progress.get(video.id)?.percent ?? 0}
          watched={progress.get(video.id)?.completed}
          isNew={newIds.has(video.id)}
          // Selection works on groups; a stray tap must not leave it for the player.
          onPress={selectedKeys.size > 0 ? undefined : () => openVideo(video)}
        />
      ))}
    </View>
  ) : null;

  const selectedGroups = useMemo(
    () => visible.filter((g) => selectedKeys.has(g.key)),
    [visible, selectedKeys]
  );
  const selectedVideoIds = useMemo(
    () => selectedGroups.flatMap((g) => g.items.map((i) => i.id)),
    [selectedGroups],
  );
  const watchToggle = resolveWatchToggle(selectedVideoIds, progress);

  const handleDelete = useCallback(() => {
    const ids = selectedVideoIds;
    deleteVideos(ids, () => {
      setSelectedKeys(new Set());
      reload();
    });
  }, [selectedVideoIds, reload]);

  // Asset ids, not file uris: on Android the id is already a MediaStore
  // content:// uri, which is what the share intent needs.
  const handleShare = useCallback(() => {
    shareVideos(selectedVideoIds);
  }, [selectedVideoIds]);

  // Play the selection exactly: 2+ videos (within one group or across several)
  // queue as an ad-hoc list that ends after the last one, in on-screen order.
  // A lone video keeps group continuation — but a single selected group of one
  // video only ever had itself to play, so both branches agree there.
  const handlePlay = useCallback(() => {
    const ids = selectionQueueIds(visible, selectedKeys);
    if (ids.length === 0) return;
    const byId = new Map(videos.map((v) => [v.id, v]));
    const first = byId.get(ids[0]);
    if (!first) return;
    if (ids.length === 1) {
      openVideo(first);
    } else {
      const queueToken = stashQueue(ids);
      router.push({
        pathname: '/player',
        params: {
          videoId: first.id,
          uri: first.uri,
          title: first.filename,
          mode,
          queueToken,
        },
      });
    }
    setSelectedKeys(new Set());
  }, [visible, selectedKeys, videos, openVideo, mode, router]);

  const toggleWatchedInFlightRef = useRef(false);
  const handleToggleWatched = useCallback(async () => {
    if (toggleWatchedInFlightRef.current) return;
    toggleWatchedInFlightRef.current = true;
    const ids = selectedVideoIds;
    const markPlayed = watchToggle.markPlayed;
    try {
      const nowMs = Date.now();
      await setVideosPlayedState(db, ids, markPlayed, nowMs);
      setSelectedKeys(new Set());
      setProgress((prev) => {
        const next = new Map(prev);
        for (const id of ids) {
          if (markPlayed) next.set(id, { percent: 1, positionMs: 0, completed: true, lastPlayedAt: nowMs });
          else next.delete(id);
        }
        return next;
      });
    } catch (e) {
      console.warn('[library] failed to update watch state:', e);
      Alert.alert('Could not update', 'Something went wrong updating the watched state. Please try again.');
      toggleWatchedInFlightRef.current = false;
      return;
    }
    // Marking played/unplayed changes what "Continue watching" resolves to.
    // The write already succeeded, so a failed refresh is only logged.
    try {
      const rows = await getHistory(db);
      const byId = new Map(libraryVideos.map((v) => [v.id, v]));
      setResumeTarget(resolveLastPlayed(rows, byId));
    } catch (e) {
      console.warn('[library] failed to refresh resume target:', e);
    } finally {
      toggleWatchedInFlightRef.current = false;
    }
  }, [selectedVideoIds, watchToggle, db, libraryVideos]);

  const listExtraData = useMemo(
    () => ({ selectedKeys, progress, layout, newIds }),
    [selectedKeys, progress, layout, newIds],
  );

  return (
    <Screen edges={['left', 'right']} inTabShell>
      {/* Always light over the hero artwork; follows the theme once the header
          picks up its solid background. */}
      {focused ? <StatusBar style={headerSolid ? (isDark ? 'light' : 'dark') : 'light'} /> : null}

      <FlashList
        key={`${layout}-${gridColumns}`}
        data={visible}
        keyExtractor={(g) => g.key}
        numColumns={layout === 'grid' ? gridColumns : 1}
        renderItem={renderItem}
        extraData={listExtraData}
        onScroll={onScroll}
        scrollEventThrottle={32}
        refreshControl={
          <RefreshControl
            refreshing={pulled && refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            progressBackgroundColor={colors.surfaceContainerHigh ?? colors.surfaceVariant}
            // Drop the spinner below the pinned header block.
            progressViewOffset={headerHeight}
          />
        }
        ListHeaderComponent={listHeader}
        ListFooterComponent={episodeResults}
        ListEmptyComponent={
          heroVideo && !episodeResults ? (
            <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xl * 2, gap: spacing.sm }}>
              <AppIcon
                name={refreshing ? 'sync' : 'folder_open'}
                size={56}
                color={colors.surfaceVariant ?? '#444'}
              />
              <AppText variant="headline">
                {refreshing ? 'Scanning…' : status === 'ready' ? 'No videos found' : 'Loading…'}
              </AppText>
              {status === 'ready' && !refreshing ? (
                <AppText variant="body" color={colors.onSurfaceVariant ?? colors.onSurface}>
                  Try adjusting your filters or search query.
                </AppText>
              ) : null}
            </View>
          ) : null
        }
        contentContainerStyle={{
          paddingHorizontal: gutter,
          // The screen drops its bottom safe-area edge so the list can scroll
          // under the tab bar, so that inset is repaid here instead.
          paddingBottom: spacing.xl + tabBarClearance + insets.bottom,
        }}
        bounces={true}
        overScrollMode="always"
      />

      {selectedKeys.size === 0 ? (
        <HomeHeader
          progress={headerProgress}
          query={query}
          onQueryChange={setQuery}
          mode={mode}
          onModeChange={onMode}
          layout={layout}
          onLayoutChange={onLayout}
          onSortPress={() => setSortOpen(true)}
          refreshing={refreshing}
          onHeightChange={(h) => {
            headerHeightRef.current = h;
            setHeaderHeight(h);
          }}
        />
      ) : (
        <ContextualAppBar
          selectedCount={selectedKeys.size}
          onClearSelection={() => setSelectedKeys(new Set())}
          onPlay={handlePlay}
          onShare={handleShare}
          onDelete={handleDelete}
          overflowActions={[
            // Info is per-file, so it only applies when the selected groups
            // resolve to exactly one video.
            ...(selectedVideoIds.length === 1
              ? ([
                  {
                    icon: 'info',
                    label: 'View info',
                    onPress: () => setInfoVideoId(selectedVideoIds[0]),
                  },
                ] satisfies OverflowAction[])
              : []),
            {
              icon: watchToggle.markPlayed ? 'done_all' : 'radio_button_unchecked',
              label: watchToggle.label,
              onPress: handleToggleWatched,
            },
            {
              icon: 'playlist_add',
              label: 'Add to playlist',
              onPress: () => {
                if (selectedVideoIds.length > 0) setPlaylistVideoIds(selectedVideoIds);
              },
            },
            {
              icon: 'folder_open',
              label: 'Move to group',
              onPress: () => {
                if (selectedVideoIds.length > 0) setUngroupVideoIds(selectedVideoIds);
              },
            },
          ]}
        />
      )}

      <VideoInfoSheet
        video={videos.find((v) => v.id === infoVideoId) ?? null}
        visible={infoVideoId !== null}
        onClose={() => setInfoVideoId(null)}
      />

      <SortSheet
        visible={sortOpen}
        sortKey={sortKey}
        sortDir={sortDir}
        onSelect={onSort}
        onClose={() => setSortOpen(false)}
      />
      
      <AddToPlaylistSheet
        videoIds={playlistVideoIds}
        visible={playlistVideoIds.length > 0}
        onClose={() => {
          setPlaylistVideoIds([]);
          setSelectedKeys(new Set());
        }}
      />
      <EditGroupSheet
        visible={ungroupVideoIds.length > 0}
        defaultName={ungroupVideoIds.length > 0 ? selectedGroups[0]?.title : ''}
        onClose={() => {
          setUngroupVideoIds([]);
          setSelectedKeys(new Set());
        }}
        onSubmit={async (newName) => {
          await setManualGroup(db, ungroupVideoIds, newName);
          reload();
        }}
      />
    </Screen>
  );
}
