// src/components/player/bottom-bar.tsx
import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import type { DisplayMode } from '@/player/zoom';

import { Seekbar } from './seekbar';
import { formatTime } from '@/player/format-time';
import { ON_ARTWORK } from '@/theme/resolve-theme';
import { useTheme } from '@/theme/theme-provider';
import { ChromeButton } from './chrome-button';
import { PlayerPressableScale } from './player-pressable-scale';

// Speed cycle: 1 → 1.5 → 2 → 0.5 → 1
const SPEED_CYCLE = [1, 1.5, 2, 0.5] as const;

const MODE_ICON: Record<DisplayMode, keyof typeof MaterialIcons.glyphMap> = {
  fit: 'fit-screen',
  crop: 'crop',
  stretch: 'aspect-ratio',
  pixel: 'crop-free',
};

function nextRate(current: number): number {
  const idx = SPEED_CYCLE.indexOf(current as (typeof SPEED_CYCLE)[number]);
  if (idx === -1) return 1;
  return SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length];
}

interface BottomBarProps {
  positionSec: number;
  durationSec: number;
  playing?: boolean;
  rate: number;
  onSeek: (sec: number) => void;
  onCycleRate: (newRate: number) => void;
  /** Scrub-preview lookup passed through to the seekbar. */
  previewFor?: (sec: number) => string | null;
  /** Saved-moment note lookup passed through to the seekbar scrub bubble. */
  momentNoteFor?: (sec: number) => string | null;
  displayMode: DisplayMode;
  onCycleDisplayMode: () => void;
  /** 0-1 fractions marking saved moments, passed through to the seekbar. */
  markers?: number[];
  hasMoments?: boolean;
  onPrevMoment?: () => void;
  onNextMoment?: () => void;
  loopRange?: ComponentProps<typeof Seekbar>['loopRange'];
  abLoopLabel?: string;
  abLoopActive?: boolean;
  onToggleAbLoop?: () => void;
  /** "What did they say?": rewind 10s with subtitles on for that line. Omit to hide the button. */
  onReplayLine?: () => void;
  /** True while the button's temporary subtitles are showing. */
  replayLineActive?: boolean;
}

export function BottomBar({
  positionSec,
  durationSec,
  playing,
  rate,
  onSeek,
  onCycleRate,
  previewFor,
  momentNoteFor,
  displayMode,
  onCycleDisplayMode,
  markers,
  hasMoments,
  onPrevMoment,
  onNextMoment,
  loopRange,
  abLoopLabel,
  abLoopActive,
  onToggleAbLoop,
  onReplayLine,
  replayLineActive,
}: BottomBarProps) {
  const { colors, spacing, radius } = useTheme();

  const rateLabel = `${rate}×`;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.container, { paddingHorizontal: spacing.md, paddingBottom: spacing.lg }]}>
      <Seekbar
        positionSec={positionSec}
        durationSec={durationSec}
        playing={playing}
        onSeek={onSeek}
        previewFor={previewFor}
        momentNoteFor={momentNoteFor}
        markers={markers}
        loopRange={loopRange}
      />
      <View style={styles.row}>
        <Text style={styles.timeText} numberOfLines={1} allowFontScaling={false}>
          {formatTime(positionSec)}
        </Text>
        <Text
          style={[styles.timeText, { opacity: 0.6 }]}
          numberOfLines={1}
          allowFontScaling={false}>
          {formatTime(durationSec)}
        </Text>
        <View style={styles.rightControls}>
          {hasMoments && (onPrevMoment || onNextMoment) && (
            <View
              style={[
                styles.momentNavGroup,
                { backgroundColor: ON_ARTWORK.tonal, borderRadius: radius.pill },
              ]}>
              {onPrevMoment && (
                <PlayerPressableScale onPress={onPrevMoment} style={styles.momentNavButton}>
                  <MaterialIcons name="chevron-left" size={18} color="#fff" />
                </PlayerPressableScale>
              )}
              <MaterialIcons name="bookmark" size={14} color="rgba(255,255,255,0.8)" />
              {onNextMoment && (
                <PlayerPressableScale onPress={onNextMoment} style={styles.momentNavButton}>
                  <MaterialIcons name="chevron-right" size={18} color="#fff" />
                </PlayerPressableScale>
              )}
            </View>
          )}
          {onReplayLine && (
            <ChromeButton onPress={onReplayLine} size={36} accessibilityLabel="What did they say?">
              <MaterialIcons
                name="hearing"
                size={20}
                color={replayLineActive ? colors.primary : '#fff'}
              />
            </ChromeButton>
          )}
          {onToggleAbLoop && (
            <PlayerPressableScale
              onPress={onToggleAbLoop}
              style={[
                styles.chip,
                {
                  backgroundColor: abLoopActive ? colors.primary : ON_ARTWORK.tonal,
                  borderRadius: radius.pill,
                },
              ]}>
              <Text
                style={[styles.chipText, abLoopActive && { color: colors.onPrimary }]}
                numberOfLines={1}
                allowFontScaling={false}>
                {abLoopLabel ?? 'A-B'}
              </Text>
            </PlayerPressableScale>
          )}
          <ChromeButton onPress={onCycleDisplayMode} size={36}>
            <MaterialIcons name={MODE_ICON[displayMode]} size={20} color="#fff" />
          </ChromeButton>
          <PlayerPressableScale
            onPress={() => onCycleRate(nextRate(rate))}
            style={[
              styles.chip,
              { backgroundColor: ON_ARTWORK.tonal, borderRadius: radius.pill },
            ]}>
            <Text style={styles.chipText} numberOfLines={1} allowFontScaling={false}>
              {rateLabel}
            </Text>
          </PlayerPressableScale>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timeText: {
    fontSize: 13,
    fontWeight: '500',
    marginRight: 6,
    color: '#fff',
  },
  rightControls: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  momentNavGroup: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  momentNavButton: {
    height: 36,
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    height: 36,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#fff',
  },
});
