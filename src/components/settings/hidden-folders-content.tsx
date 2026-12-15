import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { FolderIgnoreList, type FolderEntry } from '@/components/folder-ignore-list';
import type { FolderFilterMode } from '@/library/filter-videos';
import { useFilterSettings } from '@/library/filter-settings';
import { groupByFolder } from '@/library/group-videos';
import { useLibraryData } from '@/library/library-provider';
import { useTheme } from '@/theme/theme-provider';

const FOLDER_MODES: { value: FolderFilterMode; label: string }[] = [
  { value: 'exclude', label: 'Hide selected' },
  { value: 'include', label: 'Only show selected' },
];

function basename(path: string): string {
  const trimmed = path.replace(/\/+$/, '');
  const lastSlash = trimmed.lastIndexOf('/');
  return (lastSlash >= 0 ? trimmed.slice(lastSlash + 1) : trimmed) || 'Unknown';
}

export function HiddenFoldersContent() {
  const { colors, radius, spacing } = useTheme();
  const { filter, setFolderMode, toggleFolder } = useFilterSettings();
  const { videos: allVideos } = useLibraryData();
  const folderEntries = useMemo<FolderEntry[]>(() => {
    const entries: FolderEntry[] = groupByFolder(allVideos, new Map()).map((g) => ({
      path: g.key,
      name: g.title,
      count: g.count,
    }));
    const known = new Set(entries.map((e) => e.path));
    for (const path of filter.ignoredFolders) {
      if (known.has(path)) continue;
      known.add(path);
      entries.push({ path, name: basename(path), count: 0 });
    }
    return entries.sort((a, b) => a.name.localeCompare(b.name));
  }, [allVideos, filter.ignoredFolders]);

  const mode = filter.folderMode ?? 'exclude';
  const selectedFolders = new Set(filter.ignoredFolders);
  const unselectedPaths = folderEntries.filter(({ path }) => !selectedFolders.has(path)).map(({ path }) => path);

  const clearSelection = () => {
    for (const path of [...filter.ignoredFolders]) toggleFolder(path);
  };

  return (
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
      {filter.ignoredFolders.length > 0 && (
        <View style={{ alignItems: 'flex-end', marginBottom: spacing.sm }}>
          <Pressable
            accessibilityRole="button"
            onPress={clearSelection}
            hitSlop={8}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm }}
          >
            <AppText variant="label" color={colors.primary}>
              Clear selection
            </AppText>
          </Pressable>
        </View>
      )}
      <FolderIgnoreList folders={folderEntries} ignoredFolders={unselectedPaths} onToggle={toggleFolder} />
    </ScrollView>
  );
}
