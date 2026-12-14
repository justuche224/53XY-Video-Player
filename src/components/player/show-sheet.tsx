import type { JSX } from 'react';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';

import { PressableScale } from '@/components/pressable-scale';
import type { ShowPrefs, ShowPrefsPatch, TrackMemory } from '@/db/show-prefs-repo';
import { SNACKBAR_MS } from '@/moments/moment-policy';
import { captureCreditsSec } from '@/player/credits';
import { formatTime } from '@/player/format-time';
import { SKIP_INTRO_OPTIONS } from '@/player/player-prefs';
import { isDisplayMode, modeLabel } from '@/player/zoom';
import { useTheme } from '@/theme/theme-provider';
import { usePlayerGestureRelations } from './player-gesture-relations';
import { PlayerPressableScale } from './player-pressable-scale';

interface ShowSheetProps {
  showTitle: string;
  prefs: ShowPrefs;
  globalIntroSec: number;
  /** Omit outside the player: hides the capture button. */
  capture?: { positionSec: number; durationSec: number };
  labels: { audio: string | null; subtitle: string | null; displayMode: string | null };
  onPatch: (p: ShowPrefsPatch) => void;
  onReset: () => void;
  onClose: () => void;
}

function trackLabel(track: TrackMemory | null) {
  if (!track) return null;
  return track.name || track.language || (track.index === null ? null : `Track ${track.index + 1}`);
}

export function ShowSheet({
  showTitle, prefs, globalIntroSec, capture, labels, onPatch, onReset, onClose,
}: ShowSheetProps): JSX.Element {
  const { colors, spacing, radius } = useTheme();
  const creditsSec = capture ? captureCreditsSec(capture.positionSec, capture.durationSec) : null;
  const rows = [
    {
      field: 'rate',
      label: 'Speed',
      value: prefs.rate === null ? null : `${prefs.rate}×`,
    },
    {
      field: 'audio',
      label: 'Audio',
      value: labels.audio ?? trackLabel(prefs.audio),
    },
    {
      field: 'subtitle',
      label: 'Subtitles',
      value: labels.subtitle ?? (prefs.subtitle === 'off' ? 'Off' : trackLabel(prefs.subtitle)),
    },
    {
      field: 'displayMode',
      label: 'Picture',
      value: labels.displayMode ?? (isDisplayMode(prefs.displayMode)
        ? modeLabel(prefs.displayMode)
        : prefs.displayMode),
    },
  ] as const;

  const labelColor = { color: colors.onSurface };
  const actionColor = { color: colors.primary };

  function clearButton(label: string, patch: ShowPrefsPatch) {
    return (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={label}
        style={styles.action}
        onPress={() => onPatch(patch)}>
        <Text style={[styles.actionLabel, actionColor]}>Clear</Text>
      </PressableScale>
    );
  }

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[
          styles.sheet,
          {
            backgroundColor: colors.surface,
            borderRadius: radius.xl,
            marginHorizontal: spacing.md,
            padding: spacing.lg,
          },
        ]}>
          <View style={[styles.handle, { backgroundColor: colors.outline }]} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.sm }}>
            <Text accessibilityRole="header" style={[styles.header, labelColor]}>{showTitle}</Text>
            <Text style={labelColor}>Intro skip</Text>
            <View style={styles.chips}>
              {[null, ...SKIP_INTRO_OPTIONS].map((value) => (
                <Pressable
                  key={value ?? 'default'}
                  accessibilityRole="button"
                  accessibilityState={{ selected: prefs.introSec === value }}
                  onPress={() => onPatch({ introSec: value })}
                  style={[
                    styles.chip,
                    {
                      borderRadius: radius.pill,
                      borderColor: prefs.introSec === value ? colors.primary : colors.outline,
                    },
                  ]}>
                  <Text style={prefs.introSec === value ? actionColor : labelColor}>
                    {value === null ? `Default (${globalIntroSec}s)` : value === 0 ? 'Off' : value}
                  </Text>
                </Pressable>
              ))}
            </View>
            {capture && (
              <PressableScale
                accessibilityRole="button"
                disabled={creditsSec === null}
                style={[styles.action, creditsSec === null && styles.disabled]}
                onPress={() => {
                  if (creditsSec !== null) onPatch({ creditsSec });
                }}>
                <Text style={[styles.actionLabel, actionColor]}>Credits start here</Text>
              </PressableScale>
            )}
            {prefs.creditsSec !== null && (
              <View style={styles.row}>
                <Text style={[styles.rowLabel, labelColor]}>
                  {`Next episode starts ${formatTime(prefs.creditsSec)} before the end`}
                </Text>
                {clearButton('Clear credits', { creditsSec: null })}
              </View>
            )}
            {rows.map(({ field, label, value }) => prefs[field] !== null && (
              <View key={field} style={styles.row}>
                <View style={styles.rowLabel}>
                  <Text style={labelColor}>{label}</Text>
                  {value !== null && <Text style={{ color: colors.onSurfaceVariant }}>{value}</Text>}
                </View>
                {clearButton(`Clear ${label.toLowerCase()}`, { [field]: null })}
              </View>
            ))}
            <PressableScale
              accessibilityRole="button"
              style={styles.action}
              onPress={onReset}>
              <Text style={[styles.actionLabel, actionColor]}>Reset all</Text>
            </PressableScale>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function CreditsNudgeSnackbar({ onSet, onDismiss }: { onSet: () => void; onDismiss: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const relations = usePlayerGestureRelations();
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);
  const handled = useRef(false);
  const dismiss = useCallback(() => {
    if (handled.current) return;
    handled.current = true;
    dismissRef.current();
  }, []);

  useEffect(() => {
    const timer = setTimeout(dismiss, SNACKBAR_MS);
    return () => clearTimeout(timer);
  }, [dismiss]);

  const swipe = useMemo(() => {
    const gesture = Gesture.Pan()
      .activeOffsetX([-24, 24])
      .failOffsetY([-16, 16])
      .onEnd(({ translationX }) => {
        'worklet';
        if (Math.abs(translationX) >= 48) scheduleOnRN(dismiss);
      });
    if (relations) gesture.blocksExternalGesture(...relations);
    return gesture;
  }, [dismiss, relations]);

  return (
    <GestureDetector gesture={swipe}>
      <View
        accessibilityLiveRegion="polite"
        style={[
          styles.snackbar,
          {
            backgroundColor: colors.inverseSurface ?? 'rgba(30,30,30,0.92)',
            borderRadius: radius.md,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.sm,
            marginHorizontal: spacing.lg,
            marginBottom: spacing.xl,
          },
        ]}>
        <Text style={[styles.snackbarLabel, { color: colors.inverseOnSurface ?? '#fff' }]}>
          Always go to the next episode from here?
        </Text>
        <PlayerPressableScale
          onPress={() => {
            if (handled.current) return;
            handled.current = true;
            onSet();
          }}
          style={styles.snackbarAction}>
          <Text style={[styles.actionLabel, { color: colors.inversePrimary ?? '#90caf9' }]}>Set</Text>
        </PlayerPressableScale>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '90%',
    marginBottom: 24,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 12,
  },
  header: {
    fontSize: 16,
    fontWeight: '700',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rowLabel: {
    flex: 1,
  },
  action: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  actionLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.45,
  },
  snackbar: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 6,
  },
  snackbarLabel: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  snackbarAction: {
    paddingHorizontal: 4,
  },
});
