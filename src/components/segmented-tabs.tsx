// src/components/segmented-tabs.tsx
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { AppText } from './app-text';
import { MOTION, resolveSpring } from '@/theme/motion';
import { ON_ARTWORK } from '@/theme/resolve-theme';
import { useTheme } from '@/theme/theme-provider';

const OPTIONS: { key: 'name' | 'folder'; label: string }[] = [
  { key: 'name', label: 'Videos' },
  { key: 'folder', label: 'Folders' },
];

const PAD = 4;

export function SegmentedTabs({
  value,
  onChange,
  tone = 'surface',
}: {
  value: 'name' | 'folder';
  onChange: (v: 'name' | 'folder') => void;
  /**
   * `artwork` is the fixed dark chip used in the Home header. It reads correctly
   * both over the hero artwork and over the page background in either scheme, so
   * the pinned header never has to animate this control's colours.
   */
  tone?: 'surface' | 'artwork';
}) {
  const { colors, radius } = useTheme();
  const reducedMotion = useReducedMotion();
  const [innerWidth, setInnerWidth] = useState(0);
  const activeIdx = value === 'folder' ? 1 : 0;

  const progress = useSharedValue(activeIdx);
  useEffect(() => {
    progress.value = withSpring(activeIdx, resolveSpring(MOTION.defaultSpatial, reducedMotion));
  }, [activeIdx, progress, reducedMotion]);

  const segWidth = innerWidth > 0 ? innerWidth / OPTIONS.length : 0;
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * segWidth }],
  }));

  const onArtwork = tone === 'artwork';
  const container = onArtwork
    ? ON_ARTWORK.chip
    : (colors.surfaceContainerHigh ?? colors.surfaceVariant ?? '#222');
  const inactive = onArtwork ? ON_ARTWORK.secondary : (colors.onSurfaceVariant ?? colors.onSurface);

  return (
    <View style={[styles.outer, { backgroundColor: container, borderRadius: radius.pill }]}>
      <View
        style={styles.inner}
        onLayout={(e) => setInnerWidth(e.nativeEvent.layout.width)}>
        {segWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.thumb,
              {
                width: segWidth,
                borderRadius: radius.pill,
                backgroundColor: colors.primary,
              },
              thumbStyle,
            ]}
          />
        ) : null}
        {OPTIONS.map((o) => {
          const active = o.key === value;
          return (
            <Pressable
              key={o.key}
              onPress={() => {
                if (!active) {
                  void Haptics.selectionAsync();
                  onChange(o.key);
                }
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={styles.pill}>
              <AppText variant="label" color={active ? (colors.onPrimary ?? '#fff') : inactive}>
                {o.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { padding: PAD, alignSelf: 'flex-start' },
  inner: { flexDirection: 'row', position: 'relative' },
  thumb: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  pill: { minWidth: 88, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 7 },
});
