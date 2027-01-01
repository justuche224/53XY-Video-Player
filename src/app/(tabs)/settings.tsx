import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/app-bar';
import { AppIcon, type AppIconName } from '@/components/app-icon';
import { AppText } from '@/components/app-text';
import { ConstrainedContent } from '@/components/constrained-container';
import { ListItem } from '@/components/list-item';
import { Screen } from '@/components/screen';
import { AboutSettingsContent } from '@/components/settings/about-settings-content';
import { AppearanceSettingsContent } from '@/components/settings/appearance-settings-content';
import { HiddenFoldersContent } from '@/components/settings/hidden-folders-content';
import { LibraryFiltersContent } from '@/components/settings/library-filters-content';
import { PlayerSettingsContent } from '@/components/settings/player-settings-content';
import { StorageSettingsContent } from '@/components/settings/storage-settings-content';
import { SettingsGroup } from '@/components/settings-group';
import { useTabBarClearance } from '@/components/tab-bar';
import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

type SettingsSection = 'appearance' | 'player' | 'library-filters' | 'hidden-folders' | 'storage' | 'about';

const SECTIONS: {
  key: SettingsSection;
  icon: AppIconName;
  title: string;
  subtitle: string;
  route: string;
}[] = [
  {
    key: 'appearance',
    icon: 'palette',
    title: 'Appearance',
    subtitle: 'Theme, true-black OLED dark mode',
    route: '/settings/appearance',
  },
  {
    key: 'player',
    icon: 'play_circle',
    title: 'Player',
    subtitle: 'Background play, Picture in Picture',
    route: '/settings/player',
  },
  {
    key: 'library-filters',
    icon: 'filter_list',
    title: 'Library filters',
    subtitle: 'Hide videos by length or name',
    route: '/settings/library-filters',
  },
  {
    key: 'hidden-folders',
    icon: 'folder',
    title: 'Hidden folders',
    subtitle: 'Choose which folders appear',
    route: '/settings/hidden-folders',
  },
  {
    key: 'storage',
    icon: 'backup',
    title: 'Storage & backup',
    subtitle: 'Back up your history, free up space',
    route: '/settings/storage',
  },
  {
    key: 'about',
    icon: 'info',
    title: 'About',
    subtitle: 'Version & info',
    route: '/settings/about',
  },
];

function renderSectionContent(section: SettingsSection) {
  switch (section) {
    case 'appearance':
      return <AppearanceSettingsContent />;
    case 'player':
      return <PlayerSettingsContent />;
    case 'library-filters':
      return <LibraryFiltersContent />;
    case 'hidden-folders':
      return <HiddenFoldersContent />;
    case 'storage':
      return <StorageSettingsContent />;
    case 'about':
      return <AboutSettingsContent embedded />;
  }
}

export default function SettingsScreen() {
  const router = useRouter();
  const { colors, spacing, radius } = useTheme();
  const { twoPaneSettings, horizontalPadding } = useLayout();
  const insets = useSafeAreaInsets();
  const tabBarClearance = useTabBarClearance();
  const [activeSection, setActiveSection] = useState<SettingsSection>('appearance');

  if (twoPaneSettings) {
    const activeMeta = SECTIONS.find((s) => s.key === activeSection) ?? SECTIONS[0];
    return (
      <Screen inTabShell>
        <View style={styles.splitRoot}>
          <View
            style={[
              styles.masterPane,
              {
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.lg,
                backgroundColor: colors.surfaceContainerLowest ?? colors.background,
              },
            ]}
          >
            <AppBar title="Settings" />
            <ScrollView contentContainerStyle={{ gap: spacing.xs, paddingBottom: spacing.xl }} bounces>
              {SECTIONS.map((s) => {
                const selected = s.key === activeSection;
                return (
                  <Pressable
                    key={s.key}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    onPress={() => setActiveSection(s.key)}
                    style={[
                      styles.categoryItem,
                      {
                        borderRadius: radius.pill,
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.md,
                        gap: spacing.md,
                        backgroundColor: selected
                          ? (colors.secondaryContainer ?? colors.primaryContainer ?? colors.surfaceVariant)
                          : 'transparent',
                      },
                    ]}
                  >
                    <AppIcon
                      name={s.icon}
                      size={22}
                      weight={selected ? 'bold' : 'regular'}
                      color={
                        selected
                          ? (colors.onSecondaryContainer ?? colors.onPrimaryContainer ?? colors.primary)
                          : (colors.onSurfaceVariant ?? colors.onSurface)
                      }
                    />
                    <View style={styles.categoryCopy}>
                      <AppText
                        variant="titleSmall"
                        color={
                          selected
                            ? (colors.onSecondaryContainer ?? colors.onPrimaryContainer ?? colors.onSurface)
                            : colors.onSurface
                        }
                      >
                        {s.title}
                      </AppText>
                      <AppText
                        variant="meta"
                        numberOfLines={1}
                        color={
                          selected
                            ? (colors.onSecondaryContainer ?? colors.onSurfaceVariant ?? colors.onSurface)
                            : (colors.onSurfaceVariant ?? colors.onSurface)
                        }
                      >
                        {s.subtitle}
                      </AppText>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <View style={[styles.detailPane, { paddingHorizontal: horizontalPadding, paddingTop: spacing.lg }]}>
            <ConstrainedContent flex>
              <AppBar title={activeMeta.title} />
              {renderSectionContent(activeSection)}
            </ConstrainedContent>
          </View>
        </View>
      </Screen>
    );
  }

  return (
    <Screen inTabShell style={{ paddingHorizontal: horizontalPadding, paddingTop: spacing.lg }}>
      <ConstrainedContent flex>
        <AppBar title="Settings" />
        <ScrollView
          contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xl + tabBarClearance + insets.bottom }}
          bounces
          overScrollMode="always"
        >
          <SettingsGroup>
            <ListItem icon="palette" title="Appearance" subtitle="Theme, true-black OLED dark mode" onPress={() => router.push('/settings/appearance' as any)} />
            <ListItem icon="play_circle" title="Player" subtitle="Background play, Picture in Picture" onPress={() => router.push('/settings/player' as any)} />
            <ListItem icon="filter_list" title="Library filters" subtitle="Hide videos by length or name" onPress={() => router.push('/settings/library-filters' as any)} />
            <ListItem icon="folder" title="Hidden folders" subtitle="Choose which folders appear" onPress={() => router.push('/settings/hidden-folders' as any)} />
            <ListItem icon="backup" title="Storage & backup" subtitle="Back up your history, free up space" onPress={() => router.push('/settings/storage' as any)} />
          </SettingsGroup>
          <SettingsGroup>
            <ListItem icon="info" title="About" subtitle="Version & info" onPress={() => router.push('/settings/about' as any)} />
          </SettingsGroup>
        </ScrollView>
      </ConstrainedContent>
    </Screen>
  );
}

const styles = StyleSheet.create({
  splitRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  masterPane: {
    width: 280,
  },
  detailPane: {
    flex: 1,
  },
  categoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
  },
  categoryCopy: {
    flex: 1,
    gap: 2,
  },
});
