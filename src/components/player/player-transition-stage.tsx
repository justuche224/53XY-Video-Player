import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  type AnimatedStyle,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import {
  canReverseTransition,
  clearPlayerTransition,
  computeMorphTransform,
  computePlayerTargetRect,
  peekPlayerTransition,
  type PlayerTransitionPayload,
  type ScreenRect,
} from '@/player/player-transition';
import { MOTION } from '@/theme/motion';

const FIRST_FRAME_TIMEOUT_MS = 500;
const FALLBACK_DISMISS_MS = 160;

export interface PlayerTransitionController {
  backdropStyle: AnimatedStyle<ViewStyle>;
  contentStyle: AnimatedStyle<ViewStyle>;
  overlayProps: PlayerTransitionOverlayProps | null;
  isEntering: boolean;
  isDismissing: boolean;
  onFirstFrameRender: () => void;
  dismiss: () => void;
}

export interface PlayerTransitionOverlayProps {
  thumbUri: string;
  targetRect: ScreenRect;
  morphStyle: AnimatedStyle<ViewStyle>;
  imageStyle: AnimatedStyle<ViewStyle>;
}

/**
 * Coordinates the Android-native-feel thumbnail-to-player shared transition:
 * - Enter: morphs the tapped thumbnail from `sourceRect` + `sourceRadius` into
 *   the video's letterboxed `targetRect` via pure GPU FLIP transforms (zero
 *   layout properties animated per frame) while fading the OLED black backdrop
 *   in, then crossfades cleanly once `VideoView.onFirstFrameRender` fires.
 * - Dismiss: reverses the morph back into `sourceRect` when the same video and
 *   orientation are active, or falls back to a crisp M3 scale-down + fade-out.
 */
export function usePlayerTransition({
  videoId,
  windowWidth,
  windowHeight,
  onCompleteDismiss,
}: {
  videoId: string;
  windowWidth: number;
  windowHeight: number;
  onCompleteDismiss: () => void;
}): PlayerTransitionController {
  const reducedMotion = useReducedMotion();
  // Capture the handoff payload once on mount so subsequent re-renders or
  // next-episode transitions keep the original launch geometry intact.
  const payloadRef = useRef<PlayerTransitionPayload | null | undefined>(undefined);
  if (payloadRef.current === undefined) {
    payloadRef.current = peekPlayerTransition(videoId);
  }
  const payload = payloadRef.current;
  const hasSharedThumb = Boolean(payload?.thumbUri && !reducedMotion);

  const [phase, setPhase] = useState<'entering' | 'idle' | 'dismissing'>(() =>
    hasSharedThumb ? 'entering' : 'idle',
  );
  const firstFrameRef = useRef(false);
  const morphSettledRef = useRef(!hasSharedThumb);
  const dismissingRef = useRef(false);
  const dismissedRef = useRef(false);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissCallbackRef = useRef(onCompleteDismiss);
  dismissCallbackRef.current = onCompleteDismiss;

  const morphProgress = useSharedValue(hasSharedThumb ? 0 : 1);
  const overlayOpacity = useSharedValue(hasSharedThumb ? 1 : 0);
  const backdropOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const contentOpacity = useSharedValue(hasSharedThumb ? 0 : reducedMotion ? 1 : 0);
  const dismissScale = useSharedValue(1);

  const targetRect = computePlayerTargetRect(
    windowWidth,
    windowHeight,
    payload?.aspectRatio,
  );

  // Store source/target coordinates in shared values so the UI-thread worklet
  // computes GPU transforms cleanly without recreating animated styles.
  const srcX = useSharedValue(payload?.sourceRect.x ?? 0);
  const srcY = useSharedValue(payload?.sourceRect.y ?? 0);
  const srcW = useSharedValue(payload?.sourceRect.width ?? windowWidth);
  const srcH = useSharedValue(payload?.sourceRect.height ?? windowHeight);
  const srcR = useSharedValue(payload?.sourceRadius ?? 0);

  const dstX = useSharedValue(targetRect.x);
  const dstY = useSharedValue(targetRect.y);
  const dstW = useSharedValue(targetRect.width);
  const dstH = useSharedValue(targetRect.height);

  useEffect(() => {
    dstX.value = targetRect.x;
    dstY.value = targetRect.y;
    dstW.value = targetRect.width;
    dstH.value = targetRect.height;
  }, [dstH, dstW, dstX, dstY, targetRect.height, targetRect.width, targetRect.x, targetRect.y]);

  const revealLiveVideo = useCallback(() => {
    contentOpacity.value = withTiming(1, { duration: 120 });
    overlayOpacity.value = withTiming(0, { duration: 140 }, (finished) => {
      'worklet';
      if (finished) scheduleOnRN(setPhase, 'idle');
    });
  }, [contentOpacity, overlayOpacity]);

  const maybeFinishEnter = useCallback(() => {
    if (dismissingRef.current) return;
    if (morphSettledRef.current && firstFrameRef.current) {
      revealLiveVideo();
    }
  }, [revealLiveVideo]);

  // Kick off the enter animation on the first VSync after mount commit so
  // PlayerScreen's synchronous player/hook mount work never eats the first
  // 100ms of the spring curve and causes a mid-flight teleport.
  useEffect(() => {
    if (reducedMotion) {
      backdropOpacity.value = 1;
      contentOpacity.value = 1;
      overlayOpacity.value = 0;
      return;
    }

    if (!hasSharedThumb) {
      backdropOpacity.value = withSpring(1, MOTION.fastEffects);
      contentOpacity.value = withTiming(1, { duration: 160 });
      return;
    }

    const onMorphSettled = () => {
      morphSettledRef.current = true;
      maybeFinishEnter();
    };

    const rafId = requestAnimationFrame(() => {
      if (dismissingRef.current) return;
      backdropOpacity.value = withSpring(1, MOTION.fastEffects);
      morphProgress.value = withSpring(1, MOTION.defaultSpatial, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(onMorphSettled);
      });
    });

    // Safety timer: even if `onFirstFrameRender` hasn't fired (e.g. audio-only
    // or slow codec init), reveal the live stage so the user is never stuck on
    // a frozen thumbnail.
    const safety = setTimeout(() => {
      if (dismissingRef.current) return;
      firstFrameRef.current = true;
      morphSettledRef.current = true;
      revealLiveVideo();
    }, FIRST_FRAME_TIMEOUT_MS);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(safety);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Clear only our own stashed payload on unmount so a future rapid tap is
  // never wiped by an outgoing player's cleanup.
  useEffect(() => () => {
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    clearPlayerTransition(payloadRef.current);
  }, []);

  const onFirstFrameRender = useCallback(() => {
    if (firstFrameRef.current) return;
    firstFrameRef.current = true;
    maybeFinishEnter();
  }, [maybeFinishEnter]);

  const finishDismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    clearPlayerTransition(payloadRef.current);
    dismissCallbackRef.current();
  }, []);

  const dismiss = useCallback(() => {
    if (dismissingRef.current) return;
    dismissingRef.current = true;

    if (reducedMotion) {
      finishDismiss();
      return;
    }

    const canReverse =
      Boolean(payload?.thumbUri) &&
      canReverseTransition(payload, { width: windowWidth, height: windowHeight }, videoId);

    if (canReverse) {
      setPhase('dismissing');
      morphProgress.value = 1;
      overlayOpacity.value = 1;
      contentOpacity.value = 0;
      backdropOpacity.value = withTiming(0, { duration: 180 });
      morphProgress.value = withSpring(0, MOTION.defaultSpatial, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(finishDismiss);
      });
      // Safety guard in case the spring callback is interrupted.
      dismissTimerRef.current = setTimeout(() => {
        finishDismiss();
      }, 420);
      return;
    }

    // Fallback dismiss: M3 Expressive scale-down + fade-out.
    // Mark dismissing immediately so Android's SurfaceView detaches on frame 1.
    setPhase('dismissing');
    backdropOpacity.value = withTiming(0, { duration: FALLBACK_DISMISS_MS });
    contentOpacity.value = withTiming(0, { duration: FALLBACK_DISMISS_MS });
    dismissScale.value = withTiming(0.92, { duration: FALLBACK_DISMISS_MS }, (finished) => {
      'worklet';
      if (finished) scheduleOnRN(finishDismiss);
    });
    dismissTimerRef.current = setTimeout(() => {
      finishDismiss();
    }, FALLBACK_DISMISS_MS + 100);
  }, [
    backdropOpacity,
    contentOpacity,
    dismissScale,
    finishDismiss,
    morphProgress,
    overlayOpacity,
    payload,
    reducedMotion,
    videoId,
    windowHeight,
    windowWidth,
  ]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const contentStyle = useAnimatedStyle(() => ({
    opacity: contentOpacity.value,
    transform: [{ scale: dismissScale.value }],
  }));

  const morphStyle = useAnimatedStyle(() => {
    const t = computeMorphTransform(
      { x: srcX.value, y: srcY.value, width: srcW.value, height: srcH.value },
      { x: dstX.value, y: dstY.value, width: dstW.value, height: dstH.value },
      srcR.value,
      morphProgress.value,
    );
    return {
      opacity: overlayOpacity.value,
      borderRadius: t.borderRadius,
      transform: [
        { translateX: t.translateX },
        { translateY: t.translateY },
        { scaleX: t.scaleX },
        { scaleY: t.scaleY },
      ],
    };
  });

  const imageStyle = useAnimatedStyle(() => {
    const t = computeMorphTransform(
      { x: srcX.value, y: srcY.value, width: srcW.value, height: srcH.value },
      { x: dstX.value, y: dstY.value, width: dstW.value, height: dstH.value },
      srcR.value,
      morphProgress.value,
    );
    return {
      transform: [{ scaleX: t.innerScaleX }, { scaleY: t.innerScaleY }],
    };
  });

  const overlayProps: PlayerTransitionOverlayProps | null =
    phase !== 'idle' && payload?.thumbUri
      ? {
          thumbUri: payload.thumbUri,
          targetRect,
          morphStyle,
          imageStyle,
        }
      : null;

  return {
    backdropStyle,
    contentStyle,
    overlayProps,
    isEntering: phase === 'entering',
    isDismissing: phase === 'dismissing',
    onFirstFrameRender,
    dismiss,
  };
}

export function PlayerTransitionOverlay({ props }: { props: PlayerTransitionOverlayProps | null }) {
  if (!props) return null;
  return (
    <View style={styles.layer} pointerEvents="none">
      <Animated.View
        style={[
          styles.card,
          {
            left: props.targetRect.x,
            top: props.targetRect.y,
            width: props.targetRect.width,
            height: props.targetRect.height,
          },
          props.morphStyle,
        ]}>
        <Animated.View style={[StyleSheet.absoluteFill, props.imageStyle]}>
          <Image
            source={{ uri: props.thumbUri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFill,
    zIndex: 90,
  },
  card: {
    position: 'absolute',
    overflow: 'hidden',
    backgroundColor: '#000',
  },
});
