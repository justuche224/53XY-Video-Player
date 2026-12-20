// src/components/player/sleep-sheet.tsx
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppIcon } from '@/components/app-icon';
import { AppText } from '@/components/app-text';
import { ExpressiveSheet } from '@/components/expressive-sheet';
import { PressableScale } from '@/components/pressable-scale';
import { useTheme } from '@/theme/theme-provider';
import {
  clampCustomMinutes,
  minutesTimer,
  CUSTOM_STEP_MINUTES,
  SLEEP_PRESETS_MIN,
  type SleepTimer,
} from '@/player/sleep-timer';
import { formatTime } from '@/player/format-time';

interface SleepSheetProps {
  active: SleepTimer | null;
  /** Live remaining seconds for an active minutes timer (null otherwise). */
  remainingSec: number | null;
  onSet: (timer: SleepTimer | null) => void;
  onClose: () => void;
}

export function SleepSheet({ active, remainingSec, onSet, onClose }: SleepSheetProps) {
  const { colors, spacing } = useTheme();
  const [customMinutes, setCustomMinutes] = useState(45);

  function pick(timer: SleepTimer | null) {
    onSet(timer);
    onClose();
  }

  const rowStyle = [styles.row, { paddingHorizontal: spacing.lg, paddingVertical: spacing.md }];

  return (
    <ExpressiveSheet visible onDismiss={onClose}>
      <AppText variant="headline" style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.sm }}>
        Sleep timer
      </AppText>

      {active && (
        <View style={rowStyle}>
          <AppText variant="body" color={colors.onSurface}>
            {active.kind === 'endOfVideo'
              ? 'Active — until end of video'
              : `Active — ${remainingSec != null ? formatTime(remainingSec) : ''} left`}
          </AppText>
          <PressableScale onPress={() => pick(null)}>
            <AppText variant="label" color={colors.primary}>Cancel timer</AppText>
          </PressableScale>
        </View>
      )}

      <PressableScale onPress={() => pick({ kind: 'endOfVideo' })}>
        <View style={rowStyle}>
          <AppText variant="body" color={colors.onSurface}>End of video</AppText>
        </View>
      </PressableScale>

      {SLEEP_PRESETS_MIN.map((m) => (
        <PressableScale key={m} onPress={() => pick(minutesTimer(m, Date.now()))}>
          <View style={rowStyle}>
            <AppText variant="body" color={colors.onSurface}>{m} minutes</AppText>
          </View>
        </PressableScale>
      ))}

      <View style={rowStyle}>
        <View style={styles.stepper}>
          <PressableScale
            onPress={() => setCustomMinutes((m) => clampCustomMinutes(m - CUSTOM_STEP_MINUTES))}
            style={styles.stepButton}>
            <AppIcon name="remove_circle_outline" size={22} color={colors.onSurface} />
          </PressableScale>
          <AppText variant="title" color={colors.onSurface} style={styles.stepValue}>
            {customMinutes} min
          </AppText>
          <PressableScale
            onPress={() => setCustomMinutes((m) => clampCustomMinutes(m + CUSTOM_STEP_MINUTES))}
            style={styles.stepButton}>
            <AppIcon name="add_circle" size={22} color={colors.onSurface} />
          </PressableScale>
        </View>
        <PressableScale onPress={() => pick(minutesTimer(customMinutes, Date.now()))}>
          <AppText variant="label" color={colors.primary}>Start</AppText>
        </PressableScale>
      </View>
    </ExpressiveSheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: {
    minWidth: 68,
    textAlign: 'center',
  },
});
