import { ContainedLoadingIndicator, LoadingIndicator } from '@expo/ui/jetpack-compose';
import { size as sizeModifier } from '@expo/ui/jetpack-compose/modifiers';
import { ActivityIndicator } from 'react-native';

import { ExpressiveHost, useCanUseCompose } from './expressive-host';
import { useTheme } from '@/theme/theme-provider';

/**
 * Material 3 Expressive morphing-polygon loading indicator powered by Jetpack
 * Compose `LoadingIndicator` / `ContainedLoadingIndicator` on Android, with an
 * `ActivityIndicator` fallback on non-Android / Jest.
 */
export function ExpressiveLoader({
  size = 24,
  color,
  contained = false,
  containerColor,
}: {
  size?: number;
  color?: string;
  contained?: boolean;
  containerColor?: string;
}) {
  const { colors } = useTheme();
  const canUseCompose = useCanUseCompose();
  const fg = color ?? colors.primary;

  if (!canUseCompose) {
    return <ActivityIndicator size={size <= 24 ? 'small' : 'large'} color={fg} />;
  }

  return (
    <ExpressiveHost matchContents style={{ width: size, height: size }}>
      {contained ? (
        <ContainedLoadingIndicator
          color={fg}
          containerColor={containerColor ?? colors.primaryContainer}
          modifiers={[sizeModifier(size, size)]}
        />
      ) : (
        <LoadingIndicator color={fg} modifiers={[sizeModifier(size, size)]} />
      )}
    </ExpressiveHost>
  );
}
