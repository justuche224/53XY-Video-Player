import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  DEFAULT_SUBTITLE_STYLE,
  SUBTITLE_FONT_SIZES,
  resolveSubtitleBottomOffset,
  type SubtitleSize,
  type SubtitleStyle,
} from '@/subtitles/subtitle-style';

export type { SubtitleSize };

/**
 * Subtitle text, drawn over the video: a loaded file's, or a built-in track's
 * (see EmbeddedSubtitleOverlay).
 *
 * Player chrome, so fixed colours rather than Material You (HANDOFF §4).
 * pointerEvents none throughout: this must never enter touch dispatch or it
 * would break the gesture arena underneath.
 *
 * Not visible in PiP or background playback — it is a React view, not part
 * of the video surface.
 */
export function SubtitleOverlay({
  text,
  secondaryText,
  sizeKey,
  styleConfig,
  lifted,
}: {
  text: string;
  secondaryText?: string;
  sizeKey?: SubtitleSize;
  styleConfig?: SubtitleStyle;
  /** True when the controls chrome is visible, so the text clears the bottom bar. */
  lifted: boolean;
}) {
  const insets = useSafeAreaInsets();
  const hasPrimary = Boolean(text);
  const hasSecondary = Boolean(secondaryText);
  if (!hasPrimary && !hasSecondary) return null;

  const resolved: SubtitleStyle = styleConfig ?? {
    ...DEFAULT_SUBTITLE_STYLE,
    size: sizeKey ?? DEFAULT_SUBTITLE_STYLE.size,
  };

  const primaryFontSize = SUBTITLE_FONT_SIZES[resolved.size];
  const secondaryFontSize = Math.round(primaryFontSize * 0.85);
  const fontWeight = resolved.bold ? '700' : '500';
  const pillStyle = resolved.bgOpacity > 0
    ? [styles.pill, { backgroundColor: `rgba(0,0,0,${resolved.bgOpacity})` }]
    : undefined;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.container,
        { bottom: resolveSubtitleBottomOffset(lifted, resolved.position, insets.bottom) },
      ]}>
      {hasSecondary && (
        <View pointerEvents="none" style={[styles.lineWrap, pillStyle]}>
          <Text
            allowFontScaling={false}
            style={[
              styles.text,
              styles.secondaryText,
              { fontSize: secondaryFontSize, fontWeight },
            ]}>
            {secondaryText}
          </Text>
        </View>
      )}
      {hasPrimary && (
        <View pointerEvents="none" style={[styles.lineWrap, pillStyle]}>
          <Text
            allowFontScaling={false}
            style={[
              styles.text,
              { fontSize: primaryFontSize, fontWeight },
            ]}>
            {text}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: '5%',
    gap: 6,
  },
  lineWrap: {
    maxWidth: '100%',
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  text: {
    color: '#fff',
    textAlign: 'center',
    // A heavy shadow rather than a background box: readable over bright
    // frames without a slab of black sitting on the picture.
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  secondaryText: {
    color: 'rgba(255,255,255,0.88)',
  },
});
