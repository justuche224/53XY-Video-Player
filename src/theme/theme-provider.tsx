import { getMaterialColors, isDynamicColorAvailable } from '@expo/ui/jetpack-compose';
import { useMaterial3Theme } from '@pchmn/expo-material3-theme';
import { useSQLiteContext } from 'expo-sqlite';
import * as SystemUI from 'expo-system-ui';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { getSetting, setSetting } from '@/db/settings-repo';
import {
  isThemeMode,
  normalizeMaterialScheme,
  resolveColorScheme,
  resolveTheme,
  THEME_SETTING_KEYS,
  type ColorSchemeName,
  type Material3Scheme,
  type Material3Theme,
  type ThemeMode,
  type ThemeTokens,
} from './resolve-theme';

// Brand violet (the app-icon accent). Seeds the whole Material You palette when
// the system can't supply a dynamic source color (Android < 12, dynamic off).
export const FALLBACK_SOURCE_COLOR = '#5E4FA6';

export interface ThemePreferences {
  mode: ThemeMode;
  oled: boolean;
  setMode: (mode: ThemeMode) => void;
  setOled: (oled: boolean) => void;
}

const ThemeContext = createContext<ThemeTokens | null>(null);
const ThemePreferencesContext = createContext<ThemePreferences | null>(null);

function readComposeMaterialPalette(scheme: ColorSchemeName): Material3Scheme | null {
  if (Platform.OS !== 'android') return null;
  try {
    const raw = getMaterialColors({
      scheme,
      seedColor: isDynamicColorAvailable ? undefined : FALLBACK_SOURCE_COLOR,
    });
    if (!raw || typeof raw !== 'object') return null;
    return normalizeMaterialScheme(raw as unknown as Material3Scheme);
  } catch {
    return null;
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const systemScheme = useColorScheme();
  const { theme: fallbackTheme } = useMaterial3Theme({ fallbackSourceColor: FALLBACK_SOURCE_COLOR });

  const [mode, setModeState] = useState<ThemeMode>('system');
  const [oled, setOledState] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getSetting(db, THEME_SETTING_KEYS.mode),
      getSetting(db, THEME_SETTING_KEYS.oled),
    ])
      .then(([rawMode, rawOled]) => {
        if (cancelled) return;
        if (isThemeMode(rawMode)) setModeState(rawMode);
        if (rawOled === '1') setOledState(true);
      })
      .catch((e) => console.warn('[theme] failed to load theme preferences:', e));
    return () => {
      cancelled = true;
    };
  }, [db]);

  const setMode = useCallback(
    (next: ThemeMode) => {
      setModeState(next);
      setSetting(db, THEME_SETTING_KEYS.mode, next).catch((e) =>
        console.warn('[theme] failed to persist theme mode:', e),
      );
    },
    [db],
  );

  const setOled = useCallback(
    (next: boolean) => {
      setOledState(next);
      setSetting(db, THEME_SETTING_KEYS.oled, next ? '1' : '0').catch((e) =>
        console.warn('[theme] failed to persist OLED preference:', e),
      );
    },
    [db],
  );

  const resolvedScheme = resolveColorScheme(
    mode,
    systemScheme === 'dark' ? 'dark' : 'light',
  );

  const tokens = useMemo(() => {
    const fallback = fallbackTheme as unknown as Material3Theme;
    const nativePalette = readComposeMaterialPalette(resolvedScheme);
    const effectiveTheme: Material3Theme = nativePalette
      ? {
          light: resolvedScheme === 'light' ? nativePalette : fallback.light,
          dark: resolvedScheme === 'dark' ? nativePalette : fallback.dark,
        }
      : fallback;
    return resolveTheme(effectiveTheme, resolvedScheme, { oled });
  }, [fallbackTheme, resolvedScheme, oled]);

  // Keep the native Android root window background matched to the active page
  // background so stack transitions and edge-to-edge bars are true #000000 in
  // OLED mode instead of flashing default grey/purple.
  useEffect(() => {
    const bg = tokens.colors.background;
    if (!bg) return;
    void SystemUI.setBackgroundColorAsync(bg).catch(() => {});
  }, [tokens.colors.background]);

  const preferences = useMemo<ThemePreferences>(
    () => ({ mode, oled, setMode, setOled }),
    [mode, oled, setMode, setOled],
  );

  return (
    <ThemePreferencesContext.Provider value={preferences}>
      <ThemeContext.Provider value={tokens}>{children}</ThemeContext.Provider>
    </ThemePreferencesContext.Provider>
  );
}

export function useTheme(): ThemeTokens {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
  return ctx;
}

export function useThemePreferences(): ThemePreferences {
  const ctx = useContext(ThemePreferencesContext);
  if (!ctx) throw new Error('useThemePreferences must be used within a ThemeProvider');
  return ctx;
}
