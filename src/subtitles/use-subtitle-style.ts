import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';

import { getSetting, setSetting } from '@/db/settings-repo';
import {
  DEFAULT_SUBTITLE_STYLE,
  parseSubtitleBgOpacity,
  parseSubtitleBool,
  parseSubtitlePosition,
  parseSubtitleSize,
  type SubtitleBgOpacity,
  type SubtitlePosition,
  type SubtitleSize,
  type SubtitleStyle,
} from './subtitle-style';

type StyleKey = keyof SubtitleStyle;

const SETTING_KEYS: Readonly<Record<StyleKey, string>> = {
  size: 'subtitle_text_size',
  bgOpacity: 'subtitle.bgOpacity',
  position: 'subtitle.position',
  bold: 'subtitle.bold',
};

const PARSERS: { [K in StyleKey]: (value: string | null) => SubtitleStyle[K] } = {
  size: parseSubtitleSize,
  bgOpacity: parseSubtitleBgOpacity,
  position: parseSubtitlePosition,
  bold: parseSubtitleBool,
};

const STYLE_KEYS = Object.keys(SETTING_KEYS) as StyleKey[];

export function useSubtitleStyle() {
  const db = useSQLiteContext();
  const [style, setStyle] = useState<SubtitleStyle>(() => ({ ...DEFAULT_SUBTITLE_STYLE }));
  // Per-key edit counters: a focus load only commits keys the user has not
  // edited since that load started, so slow reads never clobber newer edits.
  const editVersionRef = useRef<Record<StyleKey, number>>({
    size: 0,
    bgOpacity: 0,
    position: 0,
    bold: 0,
  });

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const versions = { ...editVersionRef.current };
      Promise.all(STYLE_KEYS.map((name) => getSetting(db, SETTING_KEYS[name])))
        .then((stored) => {
          if (cancelled) return;
          setStyle((prev) => {
            const next = { ...prev } as Record<StyleKey, SubtitleStyle[StyleKey]>;
            STYLE_KEYS.forEach((name, i) => {
              if (versions[name] === editVersionRef.current[name]) {
                next[name] = PARSERS[name](stored[i]);
              }
            });
            // Keep identity when nothing changed so memoized consumers don't re-render.
            return STYLE_KEYS.every((name) => next[name] === prev[name]) ? prev : (next as unknown as SubtitleStyle);
          });
        })
        .catch((error) => console.warn('[subtitles] Could not read subtitle style:', error));
      return () => {
        cancelled = true;
      };
    }, [db]),
  );

  const update = useCallback(
    async <K extends StyleKey>(name: K, value: SubtitleStyle[K]) => {
      const version = ++editVersionRef.current[name];
      const key = SETTING_KEYS[name];
      setStyle((prev) => ({ ...prev, [name]: value }));
      try {
        await setSetting(db, key, String(value));
      } catch (error) {
        console.warn(`[subtitles] Could not save ${key}:`, error);
        const stored = await getSetting(db, key).catch(() => null);
        if (version === editVersionRef.current[name]) {
          setStyle((prev) => ({ ...prev, [name]: PARSERS[name](stored) }));
        }
      }
    },
    [db],
  );

  const setSize = useCallback((next: SubtitleSize) => update('size', next), [update]);
  const setBgOpacity = useCallback((next: SubtitleBgOpacity) => update('bgOpacity', next), [update]);
  const setPosition = useCallback((next: SubtitlePosition) => update('position', next), [update]);
  const setBold = useCallback((next: boolean) => update('bold', next), [update]);

  return {
    style,
    setSize,
    setBgOpacity,
    setPosition,
    setBold,
  };
}
