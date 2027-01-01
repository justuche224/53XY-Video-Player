import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { DOCK, dockSizes, expandedTabWidth, splitDockRoutes } from '@/navigation/dock-layout';
import { tabIconFor, tabLabelFor } from '@/navigation/tab-icon';
import { MOTION, resolveSpring } from '@/theme/motion';
import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

const DOCK_MARGIN_BOTTOM = 12;

// Vertical space a tab screen should leave at the bottom of its scroll content
// so the last item clears the floating dock.
export const TAB_BAR_CLEARANCE = DOCK.height + DOCK_MARGIN_BOTTOM + 16;

/**
 * Bottom clearance for tab screens: returns `TAB_BAR_CLEARANCE` when the bottom
 * floating dock is shown and `0` when the left Navigation Rail is active.
 */
export function useTabBarClearance(): number {
  const { navMode } = useLayout();
  return navMode === 'bottom' ? TAB_BAR_CLEARANCE : 0;
}

type Route = BottomTabBarProps['state']['routes'][number];

type DockColors = {
  container: string;
  indicator: string;
  activeFg: string;
  inactiveFg: string;
  ripple: string;
};

/**
 * Floating bottom dock laid out like Google Photos: a pill of tabs where the
 * selected one widens to show its label beside the icon, and Settings as a
 * separate round button on the right. Sizing rules live in `dock-layout.ts`.
 */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const { colors, shadow, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const [labelWidths, setLabelWidths] = useState<Record<string, number>>({});

  const { tabs, pinned } = splitDockRoutes(state.routes);
  const focusedKey = state.routes[state.index]?.key;

  // Until the hidden labels below report their real widths, size from a rough
  // per-character estimate so the first frame is already close.
  const widthOf = (route: Route) =>
    labelWidths[route.key] ?? tabLabelFor(route.name).length * 8;
  const widestLabel = Math.max(0, ...tabs.map(widthOf));

  const available = windowWidth - insets.left - insets.right - DOCK.marginX * 2;
  const reserved = pinned ? 0 : DOCK.gap + DOCK.height;
  const { tabWidth, labelMax } = dockSizes({
    available: available + reserved,
    tabCount: tabs.length,
    widestLabel,
  });

  const onLabelLayout = useCallback((key: string, width: number) => {
    const rounded = Math.ceil(width);
    setLabelWidths((prev) => (prev[key] === rounded ? prev : { ...prev, [key]: rounded }));
  }, []);

  const dockColors: DockColors = {
    // `surfaceContainerHigh` floats crisply over both standard M3 backgrounds and
    // OLED `#000000` without a border.
    container: colors.surfaceContainerHigh ?? colors.surfaceContainer ?? '#1c1b1f',
    indicator: colors.secondaryContainer ?? colors.primaryContainer ?? colors.primary,
    activeFg: colors.onSecondaryContainer ?? colors.onPrimaryContainer ?? colors.onPrimary ?? '#fff',
    inactiveFg: colors.onSurfaceVariant ?? '#999',
    ripple: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)',
  };
  const surfaceStyle = { backgroundColor: dockColors.container, boxShadow: isDark ? 'none' : shadow(2) };

  const press = (route: Route) => {
    const focused = route.key === focusedKey;
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) {
      void Haptics.selectionAsync();
      navigation.navigate(route.name as never);
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          bottom: Math.max(insets.bottom, DOCK_MARGIN_BOTTOM),
          left: insets.left + DOCK.marginX,
          right: insets.right + DOCK.marginX,
        },
      ]}>
      {/* Off-screen copies of the labels, measured at their natural width. */}
      <View
        style={styles.measure}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        {tabs.map((route) => (
          <Text
            key={route.key}
            style={styles.label}
            onLayout={(e) => onLabelLayout(route.key, e.nativeEvent.layout.width)}>
            {tabLabelFor(route.name)}
          </Text>
        ))}
      </View>

      <View style={styles.group} accessibilityRole="tablist">
        <View style={[styles.pill, surfaceStyle]}>
          {tabs.map((route) => (
            <DockTab
              key={route.key}
              route={route}
              focused={route.key === focusedKey}
              idleWidth={tabWidth}
              selectedWidth={expandedTabWidth(widthOf(route), labelMax)}
              labelWidth={Math.min(widthOf(route), labelMax)}
              colors={dockColors}
              onPress={() => press(route)}
            />
          ))}
        </View>

        {pinned ? (
          <View style={[styles.round, surfaceStyle]}>
            <DockRoundButton
              route={pinned}
              focused={pinned.key === focusedKey}
              colors={dockColors}
              onPress={() => press(pinned)}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Springs 0 → 1 as `focused` turns on, and back as it turns off. */
function useSelection(focused: boolean) {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    progress.value = withSpring(focused ? 1 : 0, resolveSpring(MOTION.defaultSpatial, reducedMotion));
  }, [focused, progress, reducedMotion]);
  return progress;
}

function DockTab({
  route,
  focused,
  idleWidth,
  selectedWidth,
  labelWidth,
  colors,
  onPress,
}: {
  route: Route;
  focused: boolean;
  idleWidth: number;
  selectedWidth: number;
  labelWidth: number;
  colors: DockColors;
  onPress: () => void;
}) {
  const progress = useSelection(focused);
  const icon = tabIconFor(route.name);
  const label = tabLabelFor(route.name);
  const iconInsetIdle = (idleWidth - DOCK.icon) / 2;

  // The tab widens with a slight expressive overshoot; the indicator fills it
  // early and the label fades in once there's room for it.
  const tabStyle = useAnimatedStyle(() => ({
    width: idleWidth + (selectedWidth - idleWidth) * progress.value,
  }));
  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.35], [0, 1], Extrapolation.CLAMP),
  }));
  const contentStyle = useAnimatedStyle(() => ({
    paddingLeft: iconInsetIdle + (DOCK.padStart - iconInsetIdle) * progress.value,
  }));
  const labelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.4, 1], [0, 1], Extrapolation.CLAMP),
  }));

  return (
    <Animated.View style={[styles.tab, tabStyle]}>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.indicator, { backgroundColor: colors.indicator }, indicatorStyle]}
      />
      <Pressable
        style={StyleSheet.absoluteFill}
        hitSlop={{ top: DOCK.padX, bottom: DOCK.padX }}
        android_ripple={{ color: colors.ripple, foreground: true }}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        onPress={onPress}>
        <Animated.View style={[styles.tabContent, contentStyle]}>
          <AppIcon
            name={focused ? icon.active : icon.inactive}
            size={DOCK.icon}
            color={focused ? colors.activeFg : colors.inactiveFg}
            weight={focused ? 'bold' : 'regular'}
          />
          <Animated.View style={[{ width: labelWidth, marginLeft: DOCK.labelGap }, labelStyle]}>
            <Text numberOfLines={1} style={[styles.label, { color: colors.activeFg }]}>
              {label}
            </Text>
          </Animated.View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

function DockRoundButton({
  route,
  focused,
  colors,
  onPress,
}: {
  route: Route;
  focused: boolean;
  colors: DockColors;
  onPress: () => void;
}) {
  const progress = useSelection(focused);
  const icon = tabIconFor(route.name);

  // Same indicator as the pill's tabs, as a circle that grows in from the icon.
  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.35], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: 0.6 + 0.4 * progress.value }],
  }));

  return (
    <View style={styles.roundInner}>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.indicator, { backgroundColor: colors.indicator }, indicatorStyle]}
      />
      <Pressable
        style={[StyleSheet.absoluteFill, styles.roundPress]}
        hitSlop={DOCK.padX}
        android_ripple={{ color: colors.ripple, foreground: true }}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={tabLabelFor(route.name)}
        onPress={onPress}>
        <AppIcon
          name={focused ? icon.active : icon.inactive}
          size={DOCK.icon}
          color={focused ? colors.activeFg : colors.inactiveFg}
          weight={focused ? 'bold' : 'regular'}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    zIndex: 20,
    alignItems: 'center',
  },
  measure: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 2000,
    flexDirection: 'row',
    alignItems: 'flex-start',
    opacity: 0,
  },
  group: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: DOCK.gap,
  },
  pill: {
    height: DOCK.height,
    borderRadius: DOCK.height / 2,
    paddingHorizontal: DOCK.padX,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tab: {
    height: DOCK.indicator,
    borderRadius: DOCK.indicator / 2,
    overflow: 'hidden',
  },
  indicator: {
    borderRadius: DOCK.indicator / 2,
  },
  tabContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  label: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    includeFontPadding: false,
  },
  round: {
    width: DOCK.height,
    height: DOCK.height,
    borderRadius: DOCK.height / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundInner: {
    width: DOCK.indicator,
    height: DOCK.indicator,
  },
  roundPress: {
    borderRadius: DOCK.indicator / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
