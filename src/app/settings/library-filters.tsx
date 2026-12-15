import { useRouter } from 'expo-router';

import { AppBar } from '@/components/app-bar';
import { ConstrainedContent } from '@/components/constrained-container';
import { Screen } from '@/components/screen';
import { LibraryFiltersContent } from '@/components/settings/library-filters-content';
import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

export default function LibraryFiltersScreen() {
  const router = useRouter();
  const { spacing } = useTheme();
  const { horizontalPadding } = useLayout();
  return (
    <Screen style={{ paddingHorizontal: horizontalPadding, paddingTop: spacing.lg }}>
      <ConstrainedContent flex>
        <AppBar title="Library filters" variant="detail" onBack={() => router.back()} />
        <LibraryFiltersContent />
      </ConstrainedContent>
    </Screen>
  );
}
