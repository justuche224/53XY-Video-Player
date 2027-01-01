import { useState } from 'react';

import { ClockFieldsDialog } from '@/components/clock-fields-dialog';
import { formatTime } from '@/player/format-time';
import { isValidIntroLength } from '@/player/intro';
import { SKIP_INTRO_OPTIONS } from '@/player/player-prefs';
import { SettingChips } from './setting-chips';

/** Settings → Player "Skip intro": presets plus a Custom… length. */
export function SkipIntroSetting({ value, onChange }: { value: number; onChange: (sec: number) => void }) {
  const [editing, setEditing] = useState(false);
  const isCustom = !(SKIP_INTRO_OPTIONS as readonly number[]).includes(value);

  return (
    <>
      <SettingChips<number>
        label="Skip intro"
        options={SKIP_INTRO_OPTIONS}
        selected={isCustom ? null : value}
        formatOption={(sec) => (sec === 0 ? 'Off' : `+${sec}s`)}
        onSelect={onChange}
        custom={{
          label: isCustom ? `+${formatTime(value)}` : 'Custom…',
          selected: isCustom,
          onPress: () => setEditing(true),
        }}
      />
      <ClockFieldsDialog
        visible={editing}
        title="Intro length"
        fields={[{ label: 'Intro length', initialSec: isCustom ? value : null }]}
        isValid={([sec]) => isValidIntroLength(sec)}
        onCancel={() => setEditing(false)}
        onConfirm={([sec]) => {
          onChange(sec);
          setEditing(false);
        }}
      />
    </>
  );
}
