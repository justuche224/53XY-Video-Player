import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useRef, useState } from 'react';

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

function useSubtitleSetting<T>(
  key: string,
  initial: T,
  parse: (value: string | null) => T,
) {
  const db = useSQLiteContext();
  const [value, setValue] = useState<T>(initial);
  const editVersion = useRef(0);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const version = editVersion.current;
      getSetting(db, key)
        .then((stored) => {
          if (!cancelled && version === editVersion.current) {
            setValue(parse(stored));
          }
        })
        .catch((error) => console.warn(`[subtitles] Could not read ${key}:`, error));
      return () => {
        cancelled = true;
      };
    }, [db, key, parse]),
  );

  const update = useCallback(
    async (next: T) => {
      const version = ++editVersion.current;
      setValue(next);
      try {
        await setSetting(db, key, String(next));
      } catch (error) {
        console.warn(`[subtitles] Could not save ${key}:`, error);
        const stored = await getSetting(db, key).catch(() => null);
        if (version === editVersion.current) setValue(parse(stored));
      }
    },
    [db, key, parse],
  );

  return [value, update] as const;
}

export function useSubtitleStyle() {
  const [size, setSize] = useSubtitleSetting<SubtitleSize>(
    'subtitle_text_size',
    DEFAULT_SUBTITLE_STYLE.size,
    parseSubtitleSize,
  );
  const [bgOpacity, setBgOpacity] = useSubtitleSetting<SubtitleBgOpacity>(
    'subtitle.bgOpacity',
    DEFAULT_SUBTITLE_STYLE.bgOpacity,
    parseSubtitleBgOpacity,
  );
  const [position, setPosition] = useSubtitleSetting<SubtitlePosition>(
    'subtitle.position',
    DEFAULT_SUBTITLE_STYLE.position,
    parseSubtitlePosition,
  );
  const [bold, setBold] = useSubtitleSetting<boolean>(
    'subtitle.bold',
    DEFAULT_SUBTITLE_STYLE.bold,
    parseSubtitleBool,
  );

  const style = useMemo<SubtitleStyle>(
    () => ({ size, bgOpacity, position, bold }),
    [size, bgOpacity, position, bold],
  );

  return {
    style,
    setSize,
    setBgOpacity,
    setPosition,
    setBold,
  };
}
