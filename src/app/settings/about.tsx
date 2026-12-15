import { useRouter } from 'expo-router';

import { AppBar } from '@/components/app-bar';
import { ConstrainedContent } from '@/components/constrained-container';
import { Screen } from '@/components/screen';
import { AboutSettingsContent } from '@/components/settings/about-settings-content';
import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

export default function AboutScreen() {
  const router = useRouter();
  const { spacing } = useTheme();
  const { horizontalPadding } = useLayout();
  return (
    <Screen style={{ paddingHorizontal: horizontalPadding, paddingTop: spacing.lg }}>
      <ConstrainedContent flex>
        <AppBar title="About" variant="detail" onBack={() => router.back()} />
        <AboutSettingsContent />
      </ConstrainedContent>
    </Screen>
  );
}
