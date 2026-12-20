import { Host, isDynamicColorAvailable, type HostProps } from '@expo/ui/jetpack-compose';
import type { ReactNode } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { FALLBACK_SOURCE_COLOR, useTheme } from '@/theme/theme-provider';

/**
 * True when running on Android outside Jest (native `@expo/ui` Jetpack Compose
 * views are linked and mounted). Keeping this helper pure & centralized lets
 * every Compose-backed component fall back cleanly in Jest and on non-Android.
 */
export function useCanUseCompose(): boolean {
  return Platform.OS === 'android' && typeof jest === 'undefined';
}

/**
 * Shared `@expo/ui/jetpack-compose` `<Host>` wrapper wired to 53XY's resolved
 * `colorScheme` and brand fallback seed color so every Compose island matches
 * the app's dynamic palette 1:1.
 */
export function ExpressiveHost({
  children,
  style,
  matchContents = true,
  useViewportSizeMeasurement,
  ignoreSafeAreaKeyboardInsets,
  pointerEvents,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  matchContents?: HostProps['matchContents'];
  useViewportSizeMeasurement?: boolean;
  ignoreSafeAreaKeyboardInsets?: boolean;
  pointerEvents?: HostProps['pointerEvents'];
}) {
  const { isDark } = useTheme();
  const canUseCompose = useCanUseCompose();

  if (!canUseCompose) {
    return <View style={style}>{children}</View>;
  }

  return (
    <Host
      colorScheme={isDark ? 'dark' : 'light'}
      seedColor={isDynamicColorAvailable ? undefined : FALLBACK_SOURCE_COLOR}
      matchContents={matchContents}
      useViewportSizeMeasurement={useViewportSizeMeasurement}
      ignoreSafeAreaKeyboardInsets={ignoreSafeAreaKeyboardInsets}
      pointerEvents={pointerEvents}
      style={style}>
      {children}
    </Host>
  );
}
