import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { MOTION, resolveSpring } from '@/theme/motion';
import { ChromeButton } from './chrome-button';

const PLAY_SIZE = 72;
const SIDE_SIZE = 52;
const PLAY_RADIUS_PAUSED = PLAY_SIZE / 2; // circle at rest
const PLAY_RADIUS_PLAYING = 22; // M3 Expressive squircle while playing

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface CenterControlsProps {
  playing: boolean;
  onToggle: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  isEnded?: boolean;
}

export function CenterControls({
  playing,
  onToggle,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
  isEnded,
}: CenterControlsProps) {
  const reducedMotion = useReducedMotion();
  const springConfig = resolveSpring(MOTION.fastSpatial, reducedMotion);

  const playRadius = useSharedValue(playing ? PLAY_RADIUS_PLAYING : PLAY_RADIUS_PAUSED);
  const pressed = useSharedValue(0);

  useEffect(() => {
    playRadius.value = withSpring(
      playing ? PLAY_RADIUS_PLAYING : PLAY_RADIUS_PAUSED,
      springConfig,
    );
  }, [playing, playRadius, springConfig]);

  const playButtonStyle = useAnimatedStyle(() => ({
    borderRadius: playRadius.value,
    transform: [{ scale: 1 - pressed.value * 0.06 }],
  }));

  return (
    <View style={styles.row} pointerEvents="box-none">
      {/* Prev button — hidden when slot not filled */}
      {onPrev !== undefined ? (
        <ChromeButton onPress={onPrev} size={SIDE_SIZE} style={!hasPrev ? styles.disabled : undefined}>
          <MaterialIcons name="skip-previous" size={32} color="#fff" />
        </ChromeButton>
      ) : (
        <View style={styles.sideSpacer} pointerEvents="none" />
      )}

      {/* Play / Pause — M3 Expressive circle ↔ squircle morph */}
      <AnimatedPressable
        onPress={onToggle}
        onPressIn={() => {
          pressed.value = withSpring(1, springConfig);
        }}
        onPressOut={() => {
          pressed.value = withSpring(0, springConfig);
        }}
        accessibilityRole="button"
        accessibilityLabel={playing ? 'Pause' : isEnded ? 'Replay' : 'Play'}
        style={[styles.playButton, playButtonStyle]}>
        <MaterialIcons name={playing ? 'pause' : isEnded ? 'replay' : 'play-arrow'} size={44} color="#fff" />
      </AnimatedPressable>

      {/* Next button — hidden when slot not filled */}
      {onNext !== undefined ? (
        <ChromeButton onPress={onNext} size={SIDE_SIZE} style={!hasNext ? styles.disabled : undefined}>
          <MaterialIcons name="skip-next" size={32} color="#fff" />
        </ChromeButton>
      ) : (
        <View style={styles.sideSpacer} pointerEvents="none" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 32,
  },
  playButton: {
    width: PLAY_SIZE,
    height: PLAY_SIZE,
    backgroundColor: 'rgba(0,0,0,0.52)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideSpacer: {
    width: SIDE_SIZE,
    height: SIDE_SIZE,
  },
  disabled: {
    opacity: 0.3,
  },
});
