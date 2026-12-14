import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';

import { getSetting, setSetting } from '@/db/settings-repo';
import {
  DEFAULT_PLAYER_PREFS,
  parseBoostRate,
  parseDoubleTapSec,
  parseRememberSpeed,
  parseResumeRewind,
  parseSkipIntroSec,
  playerPrefSettingKey,
  type PlayerPrefs,
} from './player-prefs';

type PrefKey = keyof PlayerPrefs;

const PARSERS: { [K in PrefKey]: (value: string | null) => PlayerPrefs[K] } = {
  doubleTapSec: parseDoubleTapSec,
  boostRate: parseBoostRate,
  rememberSpeed: parseRememberSpeed,
  resumeRewind: parseResumeRewind,
  skipIntroSec: parseSkipIntroSec,
};

const PREF_KEYS = Object.keys(PARSERS) as PrefKey[];

const settingKey = playerPrefSettingKey;

export function usePlayerPrefs() {
  const db = useSQLiteContext();
  const [prefs, setPrefs] = useState<PlayerPrefs>(() => ({ ...DEFAULT_PLAYER_PREFS }));
  // Per-key edit counters: a focus load only commits keys the user has not
  // edited since that load started, so slow reads never clobber newer edits.
  const editVersionRef = useRef<Record<PrefKey, number>>({
    doubleTapSec: 0,
    boostRate: 0,
    rememberSpeed: 0,
    resumeRewind: 0,
    skipIntroSec: 0,
  });

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const versions = { ...editVersionRef.current };
      Promise.all(PREF_KEYS.map((name) => getSetting(db, settingKey(name))))
        .then((stored) => {
          if (cancelled) return;
          setPrefs((prev) => {
            const next = { ...prev } as Record<PrefKey, PlayerPrefs[PrefKey]>;
            PREF_KEYS.forEach((name, i) => {
              if (versions[name] === editVersionRef.current[name]) {
                next[name] = PARSERS[name](stored[i]);
              }
            });
            // Keep identity when nothing changed so memoized consumers don't re-render.
            return PREF_KEYS.every((name) => next[name] === prev[name]) ? prev : (next as unknown as PlayerPrefs);
          });
        })
        .catch((error) => console.warn('[player] Could not read player prefs:', error));
      return () => {
        cancelled = true;
      };
    }, [db]),
  );

  const update = useCallback(
    async <K extends PrefKey>(name: K, value: PlayerPrefs[K]) => {
      const version = ++editVersionRef.current[name];
      const key = settingKey(name);
      setPrefs((prev) => ({ ...prev, [name]: value }));
      try {
        await setSetting(db, key, String(value));
      } catch (error) {
        console.warn(`[player] Could not save ${key}:`, error);
        const stored = await getSetting(db, key).catch(() => null);
        if (version === editVersionRef.current[name]) {
          setPrefs((prev) => ({ ...prev, [name]: PARSERS[name](stored) }));
        }
      }
    },
    [db],
  );

  const setDoubleTapSec = useCallback(
    (next: PlayerPrefs['doubleTapSec']) => update('doubleTapSec', next),
    [update],
  );
  const setBoostRate = useCallback(
    (next: PlayerPrefs['boostRate']) => update('boostRate', next),
    [update],
  );
  const setRememberSpeed = useCallback(
    (next: PlayerPrefs['rememberSpeed']) => update('rememberSpeed', next),
    [update],
  );
  const setResumeRewind = useCallback(
    (next: PlayerPrefs['resumeRewind']) => update('resumeRewind', next),
    [update],
  );
  const setSkipIntroSec = useCallback(
    (next: PlayerPrefs['skipIntroSec']) => update('skipIntroSec', next),
    [update],
  );

  return {
    doubleTapSec: prefs.doubleTapSec,
    boostRate: prefs.boostRate,
    rememberSpeed: prefs.rememberSpeed,
    resumeRewind: prefs.resumeRewind,
    skipIntroSec: prefs.skipIntroSec,
    setDoubleTapSec,
    setBoostRate,
    setRememberSpeed,
    setResumeRewind,
    setSkipIntroSec,
  };
}
