import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Alert, SectionList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/app-bar';
import { AppIcon } from '@/components/app-icon';
import { AppText } from '@/components/app-text';
import { HistoryRow } from '@/components/history-row';
import { IconButton } from '@/components/icon-button';
import { ConstrainedContent } from '@/components/constrained-container';
import { PillButton } from '@/components/pill-button';
import { SectionHeader } from '@/components/section-header';
import { useTabBarClearance } from '@/components/tab-bar';
import { Screen } from '@/components/screen';
import { useLayout } from '@/theme/use-layout';
import { SearchBar } from '@/components/search-bar';
import { clearHistory, getHistory, removeHistory, type HistoryRow as HistoryRowData } from '@/db/history-repo';
import { assembleHistory, filterHistory } from '@/history/assemble-history';
import type { HistoryItem } from '@/history/types';
import { useLibraryData } from '@/library/library-provider';
import { useTheme } from '@/theme/theme-provider';

export default function HistoryScreen() {
  const { colors, spacing } = useTheme();
  const { horizontalPadding } = useLayout();
  const insets = useSafeAreaInsets();
  const tabBarClearance = useTabBarClearance();
  const db = useSQLiteContext();
  const router = useRouter();
  const { videos } = useLibraryData();
  const [rows, setRows] = useState<HistoryRowData[]>([]);
  const [query, setQuery] = useState('');

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getHistory(db)
        .then((data) => {
          if (!cancelled) setRows(data);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [db]),
  );

  const assembled = useMemo(
    () => assembleHistory(rows, videos, Date.now()),
    [rows, videos],
  );

  const sections = useMemo(
    () => filterHistory(assembled, query),
    [assembled, query],
  );

  const onRemove = useCallback(
    (videoId: string) => {
      setRows((prev) => prev.filter((r) => r.videoId !== videoId));
      removeHistory(db, videoId);
    },
    [db],
  );

  const onClearAll = useCallback(() => {
    if (rows.length === 0) return;
    Alert.alert('Clear watch history', 'Remove every video from your history? This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear all',
        style: 'destructive',
        onPress: () => {
          setRows([]);
          clearHistory(db);
        },
      },
    ]);
  }, [db, rows.length]);

  const openVideo = useCallback(
    (item: HistoryItem) => {
      const v = item.video;
      router.push({ pathname: '/player', params: { videoId: v.id, uri: v.uri, title: v.filename } });
    },
    [router],
  );

  return (
    <Screen inTabShell style={{ paddingHorizontal: horizontalPadding, paddingTop: spacing.lg }}>
      <ConstrainedContent flex>
        <AppBar
          title="History"
          right={
            <IconButton name="delete" onPress={onClearAll} accessibilityLabel="Clear history" />
          }
        />

        <View style={{ marginBottom: spacing.sm }}>
          <SearchBar value={query} onChangeText={setQuery} />
        </View>

        <SectionList
          sections={sections}
          keyExtractor={(item) => item.video.id}
          renderItem={({ item }) => (
            <HistoryRow
              video={item.video}
              percent={item.percent}
              watched={item.completed}
              onPress={() => openVideo(item)}
              onRemove={() => onRemove(item.video.id)}
            />
          )}
          renderSectionHeader={({ section }) => <SectionHeader title={section.title} />}
          stickySectionHeadersEnabled
          ListEmptyComponent={
            <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xl * 2, gap: spacing.sm }}>
              <AppIcon name="history" size={64} color={colors.onSurfaceVariant ?? '#444'} />
              <AppText variant="headline">No watch history yet</AppText>
              <AppText variant="body" color={colors.onSurfaceVariant ?? '#888'}>
                Videos you play will show up here.
              </AppText>
              {rows.length === 0 ? (
                <PillButton
                  label="Restore a backup"
                  icon="backup"
                  tone="tonal"
                  onPress={() => router.push('/settings/storage')}
                />
              ) : null}
            </View>
          }
          contentContainerStyle={{ paddingBottom: spacing.xl + tabBarClearance + insets.bottom }}
          bounces
          overScrollMode="always"
        />
      </ConstrainedContent>
    </Screen>
  );
}
