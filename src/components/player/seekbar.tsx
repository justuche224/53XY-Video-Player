// src/components/player/seekbar.tsx
import { LinearWavyProgressIndicator } from '@expo/ui/jetpack-compose';
import { fillMaxWidth } from '@expo/ui/jetpack-compose/modifiers';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ExpressiveHost, useCanUseCompose } from '@/components/expressive-host';
import { MOTION, resolveSpring } from '@/theme/motion';
import { useTheme } from '@/theme/theme-provider';
import { usePlayerGestureRelations } from './player-gesture-relations';
import { PreviewBubble, BUBBLE_WIDTH } from './preview-bubble';

interface SeekbarProps {
  positionSec: number;
  durationSec: number;
  /** When true, renders the M3 Expressive wavy active track on Android while playing. */
  playing?: boolean;
  onSeek: (sec: number) => void;
  /** When set, dragging shows a preview bubble above the thumb. */
  previewFor?: (sec: number) => string | null;
  /** Optional saved-moment note lookup shown in the scrub preview bubble. */
  momentNoteFor?: (sec: number) => string | null;
  /** 0-1 fractions marking saved moments. Presentational only — not interactive. */
  markers?: number[];
  loopRange?: { start: number; end: number | null } | null;
  /** True while a finger drags the bar, so the controls can stay up. */
  onScrubbingChange?: (scrubbing: boolean) => void;
}

export function Seekbar({
  positionSec,
  durationSec,
  playing = false,
  onSeek,
  previewFor,
  momentNoteFor,
  markers,
  loopRange,
  onScrubbingChange,
}: SeekbarProps) {
  const { colors } = useTheme();
  const canUseCompose = useCanUseCompose();
  const reducedMotion = useReducedMotion();
  const springConfig = resolveSpring(MOTION.fastSpatial, reducedMotion);

  // Layout width stored in a shared value so it is worklet-accessible
  const barWidth = useSharedValue(0);
  // JS-side mirror for bubble clamping.
  const [barWidthJs, setBarWidthJs] = useState(0);
  // Dragged fraction (null = not dragging) — drives the preview bubble.
  const [dragFraction, setDragFraction] = useState<number | null>(null);

  // The cleanup also covers a bar that goes away mid-drag (locked, or in
  // picture-in-picture), which would otherwise leave the controls up for good.
  const scrubbing = dragFraction !== null;
  useEffect(() => {
    if (!scrubbing) return;
    onScrubbingChange?.(true);
    return () => onScrubbingChange?.(false);
  }, [scrubbing, onScrubbingChange]);

  const isDragging = useSharedValue(false);
  const dragScale = useSharedValue(0);
  // 0–1 fraction, updated while dragging
  const dragProgress = useSharedValue(0);

  // Live progress (0–1), computed on JS thread; re-used in animated style
  const liveProgress =
    durationSec > 0 ? Math.min(1, Math.max(0, positionSec / durationSec)) : 0;
  // Mirror liveProgress into a shared value so worklets can read it. Done in an
  // effect (not during render) to avoid Reanimated's "writing during render".
  const liveProgressSV = useSharedValue(liveProgress);
  useEffect(() => {
    liveProgressSV.value = liveProgress;
  }, [liveProgress, liveProgressSV]);

  const playerGestureRelations = usePlayerGestureRelations();
  const latestRef = useRef({ onSeek, durationSec });
  latestRef.current = { onSeek, durationSec };

  const commitSeek = useCallback((fraction: number) => {
    const { onSeek: seek, durationSec: dur } = latestRef.current;
    seek(fraction * (dur > 0 ? dur : 0));
  }, []);

  const pan = useMemo(() => {
    const g = Gesture.Pan()
      .minDistance(0)
      .onBegin((e) => {
        'worklet';
        isDragging.value = true;
        dragScale.value = withSpring(1, springConfig);
        if (barWidth.value > 0) {
          const f = Math.min(1, Math.max(0, e.x / barWidth.value));
          dragProgress.value = f;
          scheduleOnRN(setDragFraction, f);
        }
      })
      .onUpdate((e) => {
        'worklet';
        if (barWidth.value > 0) {
          const f = Math.min(1, Math.max(0, e.x / barWidth.value));
          dragProgress.value = f;
          scheduleOnRN(setDragFraction, f);
        }
      })
      .onEnd(() => {
        'worklet';
        const fraction = dragProgress.value;
        // Pin the live shared value to the dragged position so the thumb stays
        // put until the next real timeUpdate arrives (up to ~1 s away), preventing
        // a backward snap when isDragging is cleared.
        liveProgressSV.value = fraction;
        isDragging.value = false;
        dragScale.value = withSpring(0, springConfig);
        scheduleOnRN(commitSeek, fraction);
      })
      .onFinalize(() => {
        'worklet';
        isDragging.value = false;
        dragScale.value = withSpring(0, springConfig);
        scheduleOnRN(setDragFraction, null);
      });
    if (playerGestureRelations) g.blocksExternalGesture(...playerGestureRelations);
    return g;
  }, [barWidth, commitSeek, dragProgress, dragScale, isDragging, liveProgressSV, playerGestureRelations, springConfig]);

  const filledStyle = useAnimatedStyle(() => {
    const progress = isDragging.value ? dragProgress.value : liveProgressSV.value;
    return { width: `${progress * 100}%` as `${number}%` };
  });

  // M3 Expressive vertical pill handle: widens and grows slightly while scrubbing.
  const thumbStyle = useAnimatedStyle(() => {
    const progress = isDragging.value ? dragProgress.value : liveProgressSV.value;
    return {
      left: `${progress * 100}%` as `${number}%`,
      transform: [
        { scaleX: 1 + dragScale.value * 0.4 },
        { scaleY: 1 + dragScale.value * 0.18 },
      ],
    };
  });

  const dragSec = dragFraction !== null ? dragFraction * durationSec : null;
  // Clamp the bubble inside the bar so it never clips at the screen edges.
  const bubbleLeft =
    dragFraction !== null && barWidthJs > 0
      ? Math.min(Math.max(dragFraction * barWidthJs, BUBBLE_WIDTH / 2), barWidthJs - BUBBLE_WIDTH / 2) -
        BUBBLE_WIDTH / 2
      : 0;

  const showWavy = canUseCompose && playing && dragFraction === null && !reducedMotion;

  return (
    <GestureDetector gesture={pan}>
      <View
        style={styles.hitArea}
        onLayout={(e) => {
          barWidth.value = e.nativeEvent.layout.width;
          setBarWidthJs(e.nativeEvent.layout.width);
        }}>
        {(previewFor || momentNoteFor) && dragSec !== null && (
          <View style={[styles.bubbleAnchor, { left: bubbleLeft }]} pointerEvents="none">
            <PreviewBubble
              targetSec={dragSec}
              frameUri={previewFor?.(dragSec) ?? null}
              momentNote={momentNoteFor?.(dragSec) ?? null}
            />
          </View>
        )}

        {showWavy ? (
          <View style={styles.wavyWrap} pointerEvents="none">
            <ExpressiveHost matchContents={{ vertical: true }} style={styles.wavyHost} pointerEvents="none">
              <LinearWavyProgressIndicator
                progress={liveProgress}
                color={colors.primary}
                trackColor="rgba(255,255,255,0.3)"
                stopSize={4}
                modifiers={[fillMaxWidth()]}
              />
            </ExpressiveHost>
          </View>
        ) : (
          <View style={[styles.track, { backgroundColor: 'rgba(255,255,255,0.3)' }]}>
            <Animated.View
              style={[styles.filled, { backgroundColor: colors.primary }, filledStyle]}
            />
            {markers?.map((fraction, i) => (
              <View
                key={`${fraction}-${i}`}
                pointerEvents="none"
                style={[styles.marker, { left: `${fraction * 100}%` }]}
              />
            ))}
            {/* M3 Expressive end stop indicator dot */}
            <View
              pointerEvents="none"
              style={[styles.stopDot, { backgroundColor: colors.primary }]}
            />
          </View>
        )}

        {showWavy && markers && markers.length > 0 ? (
          <View style={styles.markersOverlay} pointerEvents="none">
            {markers.map((fraction, i) => (
              <View
                key={`${fraction}-${i}`}
                style={[styles.marker, { left: `${fraction * 100}%` }]}
              />
            ))}
          </View>
        ) : null}

        {loopRange && (
          <View style={styles.loopOverlay} pointerEvents="none">
            {loopRange.end !== null && (
              <View
                style={[
                  styles.loopBand,
                  {
                    backgroundColor: colors.primary,
                    left: `${loopRange.start * 100}%`,
                    width: `${(loopRange.end - loopRange.start) * 100}%`,
                  },
                ]}
              />
            )}
            <View style={[styles.loopTick, { left: `${loopRange.start * 100}%` }]} />
            {loopRange.end !== null && (
              <View style={[styles.loopTick, { left: `${loopRange.end * 100}%` }]} />
            )}
          </View>
        )}

        {/* M3 Expressive vertical pill handle with dark halo gap */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            { backgroundColor: colors.primary },
            thumbStyle,
          ]}
        />
      </View>
    </GestureDetector>
  );
}

const TRACK_HEIGHT = 4;
const HANDLE_W = 4;
const HANDLE_H = 22;
const HANDLE_INSET = 6;

const styles = StyleSheet.create({
  hitArea: {
    height: 32,
    justifyContent: 'center',
  },
  bubbleAnchor: {
    position: 'absolute',
    bottom: 38,
  },
  wavyWrap: {
    marginHorizontal: HANDLE_INSET,
    justifyContent: 'center',
  },
  wavyHost: {
    width: '100%',
    height: 16,
  },
  track: {
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    overflow: 'hidden',
    marginHorizontal: HANDLE_INSET,
  },
  filled: {
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
  },
  stopDot: {
    position: 'absolute',
    right: 0,
    top: 0,
    width: TRACK_HEIGHT,
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
  },
  markersOverlay: {
    position: 'absolute',
    left: HANDLE_INSET,
    right: HANDLE_INSET,
    height: TRACK_HEIGHT,
    top: '50%',
    marginTop: -(TRACK_HEIGHT / 2),
  },
  marker: {
    position: 'absolute',
    top: 0,
    width: 2,
    height: TRACK_HEIGHT,
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
  loopOverlay: {
    position: 'absolute',
    top: '50%',
    left: HANDLE_INSET,
    right: HANDLE_INSET,
  },
  loopBand: {
    position: 'absolute',
    height: 8,
    top: -4,
    opacity: 0.45,
  },
  loopTick: {
    position: 'absolute',
    width: 2,
    height: 10,
    top: -5,
    marginLeft: -1,
    borderRadius: 1,
    backgroundColor: '#fff',
  },
  thumb: {
    position: 'absolute',
    width: HANDLE_W,
    height: HANDLE_H,
    borderRadius: HANDLE_W / 2,
    marginLeft: -(HANDLE_W / 2),
    top: '50%',
    marginTop: -(HANDLE_H / 2),
  },
});
