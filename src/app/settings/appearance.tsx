import { useRouter } from 'expo-router';

import { AppBar } from '@/components/app-bar';
import { ConstrainedContent } from '@/components/constrained-container';
import { Screen } from '@/components/screen';
import { AppearanceSettingsContent } from '@/components/settings/appearance-settings-content';
import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

export default function AppearanceSettingsScreen() {
  const router = useRouter();
  const { spacing } = useTheme();
  const { horizontalPadding } = useLayout();
  return (
    <Screen style={{ paddingHorizontal: horizontalPadding, paddingTop: spacing.lg }}>
      <ConstrainedContent flex>
        <AppBar title="Appearance" variant="detail" onBack={() => router.back()} />
        <AppearanceSettingsContent />
      </ConstrainedContent>
    </Screen>
  );
}
