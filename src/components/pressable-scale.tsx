import type { ReactNode } from 'react';
import { Pressable, type AccessibilityRole, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { MOTION, resolveSpring } from '@/theme/motion';
import { useTheme } from '@/theme/theme-provider';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function PressableScale({
  onPress,
  onLongPress,
  disabled,
  children,
  style,
  morph,
  accessibilityLabel,
  accessibilityRole,
  hitSlop,
}: {
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /**
   * M3 Expressive shape morph: the corner radius animates alongside the press
   * scale using the expressive fast spatial spring. Cards round *up* on press;
   * buttons flatten *down*, matching M3's button-group morph direction.
   */
  morph?: { from: number; to: number };
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
  hitSlop?: number;
}) {
  const pressed = useSharedValue(0);
  const reducedMotion = useReducedMotion();
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * 0.03 }],
    ...(morph
      ? { borderRadius: Math.max(0, morph.from + (morph.to - morph.from) * pressed.value) }
      : null),
  }));
  const { isDark } = useTheme();
  const springConfig = resolveSpring(MOTION.fastSpatial, reducedMotion);

  return (
    <AnimatedPressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      onPressIn={() => {
        pressed.value = withSpring(1, springConfig);
      }}
      onPressOut={() => {
        pressed.value = withSpring(0, springConfig);
      }}
      android_ripple={{ color: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityRole}
      hitSlop={hitSlop}
      style={[style, animatedStyle]}>
      {children}
    </AnimatedPressable>
  );
}
