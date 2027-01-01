import type { JSX } from 'react';
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { ON_ARTWORK } from '@/theme/resolve-theme';
import { useTheme } from '@/theme/theme-provider';
import { PlayerPressableScale } from './player-pressable-scale';

export function SkipIntroPill({ onPress, style }: { onPress: () => void; style?: StyleProp<ViewStyle> }): JSX.Element {
  const { radius } = useTheme();
  return (
    <PlayerPressableScale
      onPress={onPress}
      style={[styles.pill, { borderRadius: radius.pill, backgroundColor: ON_ARTWORK.tonal }, style]}>
      <Text style={styles.text}>Skip Intro</Text>
    </PlayerPressableScale>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-end',
    minHeight: 36,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  text: {
    fontSize: 13,
    fontWeight: '700',
    color: '#fff',
  },
});
