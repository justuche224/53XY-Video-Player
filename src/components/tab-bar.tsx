import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { tabIconFor, tabLabelFor } from '@/navigation/tab-icon';
import { MOTION, resolveSpring } from '@/theme/motion';
import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

const DOCK_HEIGHT = 64;
const DOCK_MARGIN_X = 16;
const DOCK_MARGIN_BOTTOM = 12;
const DOCK_PAD_X = 6;
const PILL_W = 56;
const PILL_H = 32;
const PILL_TOP = 8;

// Vertical space a tab screen should leave at the bottom of its scroll content
// so the last item clears the floating M3 Expressive pill dock.
export const TAB_BAR_CLEARANCE = DOCK_HEIGHT + DOCK_MARGIN_BOTTOM + 16;

/**
 * Bottom clearance for tab screens: returns `TAB_BAR_CLEARANCE` when the bottom
 * floating dock is shown and `0` when the left Navigation Rail is active.
 */
export function useTabBarClearance(): number {
  const { navMode } = useLayout();
  return navMode === 'bottom' ? TAB_BAR_CLEARANCE : 0;
}

export function TabBar({ state, navigation }: BottomTabBarProps) {
  const { colors, radius, shadow, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [rowWidth, setRowWidth] = useState(0);

  const count = state.routes.length;
  const tabWidth = rowWidth > 0 ? rowWidth / count : 0;
  const pillW = tabWidth > 0 ? Math.min(PILL_W, Math.max(40, tabWidth - 6)) : PILL_W;

  const pos = useSharedValue(state.index);
  useEffect(() => {
    pos.value = withSpring(state.index, resolveSpring(MOTION.defaultSpatial, reducedMotion));
  }, [state.index, pos, reducedMotion]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pos.value * tabWidth + (tabWidth - pillW) / 2 }],
  }));

  // Floating tonal pill dock: `surfaceContainerHigh` floats crisply over both
  // standard M3 backgrounds and OLED `#000000` without needing any border.
  const dockBg = colors.surfaceContainerHigh ?? colors.surfaceContainer ?? '#1c1b1f';
  const pillBg = colors.secondaryContainer ?? colors.primaryContainer ?? colors.primary;
  const activeFg = colors.onSecondaryContainer ?? colors.onPrimaryContainer ?? colors.onPrimary ?? '#fff';
  const inactiveFg = colors.onSurfaceVariant ?? '#999';

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          bottom: Math.max(insets.bottom, DOCK_MARGIN_BOTTOM),
          left: DOCK_MARGIN_X,
          right: DOCK_MARGIN_X,
        },
      ]}>
      <View
        style={[
          styles.dock,
          {
            height: DOCK_HEIGHT,
            borderRadius: radius.pill,
            paddingHorizontal: DOCK_PAD_X,
            backgroundColor: dockBg,
            boxShadow: isDark ? 'none' : shadow(2),
          },
        ]}>
        <View
          onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}
          style={styles.row}>
          {tabWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pill,
                {
                  width: pillW,
                  height: PILL_H,
                  borderRadius: PILL_H / 2,
                  top: PILL_TOP,
                  backgroundColor: pillBg,
                },
                pillStyle,
              ]}
            />
          ) : null}

          {state.routes.map((route, i) => {
            const icon = tabIconFor(route.name);
            const focused = state.index === i;
            return (
              <Pressable
                key={route.key}
                style={styles.tab}
                hitSlop={6}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={tabLabelFor(route.name)}
                onPress={() => {
                  const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!focused && !event.defaultPrevented) {
                    void Haptics.selectionAsync();
                    navigation.navigate(route.name as never);
                  }
                }}>
                <View style={[styles.iconBox, { height: PILL_H }]}>
                  <AppIcon
                    name={focused ? icon.active : icon.inactive}
                    size={22}
                    color={focused ? activeFg : inactiveFg}
                    weight={focused ? 'bold' : 'regular'}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.label,
                    { color: focused ? colors.onSurface : inactiveFg, fontWeight: focused ? '700' : '500' },
                  ]}>
                  {tabLabelFor(route.name)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    zIndex: 20,
  },
  dock: {
    justifyContent: 'center',
    overflow: 'hidden',
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  pill: {
    position: 'absolute',
  },
  tab: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: PILL_TOP,
    gap: 2,
  },
  iconBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 11,
  },
});
