import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { ListItem } from '@/components/list-item';
import { useOnboarding } from '@/onboarding/onboarding-provider';
import { useTheme } from '@/theme/theme-provider';

export function AboutSettingsContent({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const version = Constants.expoConfig?.version ?? '—';
  const { restart } = useOnboarding();

  // When About is a pushed route (`[(tabs), settings/about]`), collapse back to
  // `[(tabs)]` before flipping onboarding status so the gate replaces a one-deep
  // stack. When embedded inside the two-pane Settings tab, we're already at `[(tabs)]`.
  const replay = async () => {
    if (!embedded) router.dismissAll();
    await restart();
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xl * 2 }} bounces overScrollMode="always">
      <View style={{ gap: spacing.xs, paddingTop: spacing.lg }}>
        <AppText variant="display">53XY</AppText>
        <AppText variant="meta" color={colors.onSurfaceVariant ?? colors.onSurface}>Version {version}</AppText>
        <AppText variant="body" color={colors.onSurfaceVariant ?? colors.onSurface} style={{ marginTop: spacing.md }}>
          A fast, local video player with smart library grouping, resume, and Material You theming.
        </AppText>
      </View>
      <View style={{ paddingTop: spacing.xl }}>
        <ListItem
          icon="sparkles-outline"
          title="Show the tour again"
          subtitle="Replay the intro and the in-app tips"
          onPress={replay}
        />
      </View>
    </ScrollView>
  );
}
