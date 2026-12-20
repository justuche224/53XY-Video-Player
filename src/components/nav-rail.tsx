import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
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
import { NAV_RAIL_WIDTH } from '@/theme/responsive';
import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

export function NavRail({ state, navigation }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const { heightClass } = useLayout();

  const compactH = heightClass === 'compact';
  const itemHeight = compactH ? 54 : 64;
  const itemGap = compactH ? 4 : 8;
  const pillW = compactH ? 52 : 56;
  const pillH = compactH ? 28 : 32;
  const pillTop = compactH ? 4 : 6;
  const iconSize = compactH ? 22 : 24;

  const pos = useSharedValue(state.index);
  useEffect(() => {
    pos.value = withSpring(state.index, resolveSpring(MOTION.defaultSpatial, reducedMotion));
  }, [state.index, pos, reducedMotion]);

  const step = itemHeight + itemGap;
  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: pos.value * step + pillTop }],
  }));

  const barBg = colors.surfaceContainerLow ?? colors.background ?? '#1c1b1f';
  const pillBg = colors.secondaryContainer ?? colors.primaryContainer ?? colors.primary;
  const activeFg = colors.onSecondaryContainer ?? colors.onPrimaryContainer ?? colors.onPrimary ?? '#fff';
  const inactiveFg = colors.onSurfaceVariant ?? '#999';

  return (
    <View
      style={[
        styles.rail,
        {
          width: NAV_RAIL_WIDTH + insets.left,
          paddingLeft: insets.left,
          paddingTop: insets.top + (compactH ? 4 : 12),
          paddingBottom: insets.bottom + (compactH ? 4 : 12),
          backgroundColor: barBg,
        },
      ]}
    >
      <View style={[styles.column, { gap: itemGap }]}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            {
              width: pillW,
              height: pillH,
              borderRadius: pillH / 2,
              left: (NAV_RAIL_WIDTH - pillW) / 2,
              backgroundColor: pillBg,
            },
            pillStyle,
          ]}
        />

        {state.routes.map((route, i) => {
          const icon = tabIconFor(route.name);
          const focused = state.index === i;
          return (
            <Pressable
              key={route.key}
              style={[styles.item, { height: itemHeight, paddingTop: pillTop }]}
              hitSlop={6}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={tabLabelFor(route.name)}
              onPress={() => {
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) {
                  Haptics.selectionAsync();
                  navigation.navigate(route.name as never);
                }
              }}
            >
              <View style={[styles.iconBox, { height: pillH }]}>
                <AppIcon
                  name={focused ? icon.active : icon.inactive}
                  size={iconSize}
                  color={focused ? activeFg : inactiveFg}
                  weight={focused ? 'bold' : 'regular'}
                />
              </View>
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  { color: focused ? colors.onSurface : inactiveFg, fontWeight: focused ? '700' : '500' },
                ]}
              >
                {tabLabelFor(route.name)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rail: {
    justifyContent: 'center',
  },
  column: {
    width: NAV_RAIL_WIDTH,
    alignItems: 'center',
  },
  pill: {
    position: 'absolute',
    top: 0,
  },
  item: {
    width: NAV_RAIL_WIDTH,
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 3,
  },
  iconBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 11,
  },
});
