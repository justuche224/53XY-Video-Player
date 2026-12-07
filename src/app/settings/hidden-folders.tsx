import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AppBar } from '@/components/app-bar';
import { AppText } from '@/components/app-text';
import { FolderIgnoreList, type FolderEntry } from '@/components/folder-ignore-list';
import { Screen } from '@/components/screen';
import type { FolderFilterMode } from '@/library/filter-videos';
import { useFilterSettings } from '@/library/filter-settings';
import { groupByFolder } from '@/library/group-videos';
import { useLibraryData } from '@/library/library-provider';
import { useTheme } from '@/theme/theme-provider';

const FOLDER_MODES: { value: FolderFilterMode; label: string }[] = [
  { value: 'exclude', label: 'Hide selected' },
  { value: 'include', label: 'Only show selected' },
];

export default function HiddenFoldersScreen() {
  const router = useRouter();
  const { colors, radius, spacing } = useTheme();
  const { filter, setFolderMode, toggleFolder } = useFilterSettings();
  const { videos: allVideos } = useLibraryData();
  const folderEntries = useMemo<FolderEntry[]>(
    () =>
      groupByFolder(allVideos, new Map())
        .map((g) => ({ path: g.key, name: g.title, count: g.count }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [allVideos],
  );

  const mode = filter.folderMode ?? 'exclude';
  const selectedFolders = new Set(filter.ignoredFolders);
  // The list switches off paths in ignoredFolders. Here an on switch means selected.
  const unselectedPaths = folderEntries.filter(({ path }) => !selectedFolders.has(path)).map(({ path }) => path);

  return (
    <Screen style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
      <AppBar title="Hidden folders" variant="detail" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xl * 2 }} bounces overScrollMode="always">
        <View style={{
          flexDirection: 'row',
          padding: spacing.xs,
          marginBottom: spacing.md,
          borderRadius: radius.xl,
          backgroundColor: colors.surfaceContainerHigh ?? colors.surfaceVariant,
        }}>
          {FOLDER_MODES.map(({ value, label }) => {
            const selected = value === mode;
            return (
              <Pressable
                key={value}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setFolderMode(value)}
                style={{
                  flex: 1,
                  minHeight: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: spacing.sm,
                  borderRadius: radius.xl,
                  backgroundColor: selected ? colors.primary : 'transparent',
                }}
              >
                <AppText variant="label" style={{ textAlign: 'center' }} color={selected ? colors.onPrimary : colors.onSurface}>
                  {label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        <FolderIgnoreList folders={folderEntries} ignoredFolders={unselectedPaths} onToggle={toggleFolder} />
      </ScrollView>
    </Screen>
  );
}
