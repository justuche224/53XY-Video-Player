import type { JSX } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';

import { type ChapterMarks, chapterNote } from '@/chapters/chapter-marks';
import { ClockFieldsDialog } from '@/components/clock-fields-dialog';
import { ExpressiveSheet } from '@/components/expressive-sheet';
import { PressableScale } from '@/components/pressable-scale';
import type { ShowPrefs, ShowPrefsPatch, TrackMemory } from '@/db/show-prefs-repo';
import { SNACKBAR_MS } from '@/moments/moment-policy';
import { captureCreditsSec } from '@/player/credits';
import { formatTime } from '@/player/format-time';
import {
  captureIntroLengthSec,
  captureIntroStartSec,
  introMarkLabel,
  introTimesValid,
  isValidIntroLength,
} from '@/player/intro';
import { SKIP_INTRO_OPTIONS } from '@/player/player-prefs';
import { resolveIntroSec } from '@/player/show-prefs';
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
  /** What the playing episode's own chapters mark. Omit outside the player. */
  fileMarks?: ChapterMarks;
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
  showTitle, prefs, globalIntroSec, capture, fileMarks, labels, onPatch, onReset, onClose,
}: ShowSheetProps): JSX.Element {
  const { colors, spacing, radius } = useTheme();
  // A dialog replaces the sheet while open, so two native windows never stack.
  const [dialog, setDialog] = useState<'length' | 'times' | null>(null);
  const creditsSec = capture ? captureCreditsSec(capture.positionSec, capture.durationSec) : null;
  const introStartCapture = capture ? captureIntroStartSec(capture.positionSec, capture.durationSec) : null;
  const introLengthCapture = capture ? captureIntroLengthSec(capture.positionSec, prefs.introStartSec) : null;
  const resolvedIntroSec = resolveIntroSec(globalIntroSec, prefs);
  const customIntroSec = prefs.introSec !== null
    && !(SKIP_INTRO_OPTIONS as readonly number[]).includes(prefs.introSec)
    ? prefs.introSec
    : null;
  const introStartSec = prefs.introStartSec;
  const note = fileMarks
    ? chapterNote(fileMarks, { intro: resolvedIntroSec > 0, credits: prefs.creditsSec !== null })
    : null;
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

  function chip(key: string, label: string, selected: boolean, onPress: () => void) {
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={onPress}
        style={[
          styles.chip,
          { borderRadius: radius.pill, borderColor: selected ? colors.primary : colors.outline },
        ]}>
        <Text style={selected ? actionColor : labelColor}>{label}</Text>
      </Pressable>
    );
  }

  function captureButton(label: string, value: number | null, patch: (value: number) => ShowPrefsPatch) {
    return (
      <PressableScale
        accessibilityRole="button"
        disabled={value === null}
        style={[styles.action, value === null && styles.disabled]}
        onPress={() => {
          if (value !== null) onPatch(patch(value));
        }}>
        <Text style={[styles.actionLabel, actionColor]}>{label}</Text>
      </PressableScale>
    );
  }

  return (
    <>
      <ClockFieldsDialog
        visible={dialog === 'length'}
        title="Intro length"
        fields={[{ label: 'Intro length', initialSec: customIntroSec }]}
        isValid={([sec]) => isValidIntroLength(sec)}
        onCancel={() => setDialog(null)}
        onConfirm={([sec]) => {
          onPatch({ introSec: sec });
          setDialog(null);
        }}
      />
      <ClockFieldsDialog
        visible={dialog === 'times'}
        title="Intro times"
        fields={[
          { label: 'Starts at', initialSec: introStartSec },
          { label: 'Ends at', initialSec: introStartSec === null ? null : introStartSec + resolvedIntroSec },
        ]}
        isValid={([start, end]) => introTimesValid(start, end)}
        onCancel={() => setDialog(null)}
        onConfirm={([start, end]) => {
          onPatch({ introStartSec: start, introSec: end - start });
          setDialog(null);
        }}
      />
      <ExpressiveSheet
        visible={dialog === null}
        onDismiss={onClose}
        contentStyle={{ paddingHorizontal: spacing.lg, maxHeight: 520 }}>
        <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: spacing.sm }}>
              <Text accessibilityRole="header" style={[styles.header, labelColor]}>{showTitle}</Text>
              {note !== null && <Text style={{ color: colors.onSurfaceVariant }}>{note}</Text>}
              <Text style={labelColor}>Intro skip</Text>
              <View style={styles.chips}>
                {[null, ...SKIP_INTRO_OPTIONS].map((value) => chip(
                  String(value ?? 'default'),
                  value === null ? `Default (${globalIntroSec}s)` : value === 0 ? 'Off' : String(value),
                  prefs.introSec === value,
                  () => onPatch({ introSec: value }),
                ))}
                {chip(
                  'custom',
                  customIntroSec === null ? 'Custom…' : formatTime(customIntroSec),
                  customIntroSec !== null,
                  () => setDialog('length'),
                )}
              </View>
              {introStartSec === null ? (
                <PressableScale
                  accessibilityRole="button"
                  style={styles.action}
                  onPress={() => setDialog('times')}>
                  <Text style={[styles.actionLabel, actionColor]}>Set intro times</Text>
                </PressableScale>
              ) : (
                <View style={styles.row}>
                  <Text style={[styles.rowLabel, labelColor]}>
                    {introMarkLabel(introStartSec, resolvedIntroSec)}
                  </Text>
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel="Edit intro times"
                    style={styles.action}
                    onPress={() => setDialog('times')}>
                    <Text style={[styles.actionLabel, actionColor]}>Edit</Text>
                  </PressableScale>
                  {clearButton('Clear intro mark', { introStartSec: null })}
                </View>
              )}
              {capture && (
                <View style={styles.row}>
                  {captureButton('Intro starts here', introStartCapture, (sec) => ({ introStartSec: sec }))}
                  {captureButton('Intro ends here', introLengthCapture, (sec) => ({ introSec: sec }))}
                </View>
              )}
              {capture && captureButton('Credits start here', creditsSec, (sec) => ({ creditsSec: sec }))}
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
      </ExpressiveSheet>
    </>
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
