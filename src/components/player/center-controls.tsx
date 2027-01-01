import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { MOTION, resolveSpring } from '@/theme/motion';
import { ChromeButton } from './chrome-button';
import { PlayerPressableScale } from './player-pressable-scale';

const PLAY_SIZE = 72;
const SIDE_SIZE = 52;
const PLAY_RADIUS_PAUSED = PLAY_SIZE / 2; // circle at rest
const PLAY_RADIUS_PLAYING = 22; // M3 Expressive squircle while playing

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

  useEffect(() => {
    playRadius.value = withSpring(
      playing ? PLAY_RADIUS_PLAYING : PLAY_RADIUS_PAUSED,
      springConfig,
    );
  }, [playing, playRadius, springConfig]);

  const playButtonStyle = useAnimatedStyle(() => ({ borderRadius: playRadius.value }));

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

      {/* Play / Pause — M3 Expressive circle ↔ squircle morph. Not a plain
          Pressable: its taps would also reach the video and hide the controls. */}
      <PlayerPressableScale
        onPress={onToggle}
        accessibilityLabel={playing ? 'Pause' : isEnded ? 'Replay' : 'Play'}
        style={[styles.playButton, playButtonStyle]}>
        <MaterialIcons name={playing ? 'pause' : isEnded ? 'replay' : 'play-arrow'} size={44} color="#fff" />
      </PlayerPressableScale>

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
