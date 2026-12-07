import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';

import { getSetting, setSetting } from '@/db/settings-repo';
import {
  DEFAULT_PLAYER_PREFS,
  parseBoostRate,
  parseDoubleTapSec,
  parseRememberSpeed,
  parseSkipIntroSec,
  type PlayerPrefs,
} from './player-prefs';

function usePlayerSetting<K extends keyof PlayerPrefs>(
  name: K,
  parse: (value: string | null) => PlayerPrefs[K],
) {
  const db = useSQLiteContext();
  const key = `player.${name}`;
  const [value, setValue] = useState(DEFAULT_PLAYER_PREFS[name]);
  const editVersion = useRef(0);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const version = editVersion.current;
      getSetting(db, key)
        .then((stored) => {
          if (!cancelled && version === editVersion.current) setValue(parse(stored));
        })
        .catch((error) => console.warn(`[player] Could not read ${key}:`, error));
      return () => {
        cancelled = true;
      };
    }, [db, key, parse]),
  );

  const update = useCallback(async (next: PlayerPrefs[K]) => {
    const version = ++editVersion.current;
    setValue(next);
    try {
      await setSetting(db, key, String(next));
    } catch (error) {
      console.warn(`[player] Could not save ${key}:`, error);
      const stored = await getSetting(db, key).catch(() => null);
      if (version === editVersion.current) setValue(parse(stored));
    }
  }, [db, key, parse]);

  return [value, update] as const;
}

export function usePlayerPrefs() {
  const [doubleTapSec, setDoubleTapSec] = usePlayerSetting('doubleTapSec', parseDoubleTapSec);
  const [boostRate, setBoostRate] = usePlayerSetting('boostRate', parseBoostRate);
  const [rememberSpeed, setRememberSpeed] = usePlayerSetting('rememberSpeed', parseRememberSpeed);
  const [skipIntroSec, setSkipIntroSec] = usePlayerSetting('skipIntroSec', parseSkipIntroSec);

  return {
    doubleTapSec,
    boostRate,
    rememberSpeed,
    skipIntroSec,
    setDoubleTapSec,
    setBoostRate,
    setRememberSpeed,
    setSkipIntroSec,
  };
}
