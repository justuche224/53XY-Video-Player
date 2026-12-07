import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { getSetting, setSetting } from '@/db/settings-repo';
import { EMPTY_FILTER, type LibraryFilter } from './filter-videos';

const MIN_KEY = 'filter.minDurationMs';
const MAX_KEY = 'filter.maxDurationMs';
const NAME_KEY = 'filter.namePatterns';
const FOLDERS_KEY = 'filter.ignoredFolders';

interface FilterSettings {
  filter: LibraryFilter;
  setMin: (ms: number | null) => void;
  setMax: (ms: number | null) => void;
  addNamePattern: (pattern: string) => void;
  removeNamePattern: (pattern: string) => void;
  toggleFolder: (path: string) => void;
}

const FilterSettingsContext = createContext<FilterSettings | null>(null);

/** Parse a stored string into a positive ms number, or null if absent/invalid. */
function parseMs(raw: string | null): number | null {
  if (raw == null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Parse a stored JSON string into an array of strings; [] on absent/malformed. */
function parseStringArray(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function FilterSettingsProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [filter, setFilter] = useState<LibraryFilter>(EMPTY_FILTER);

  // Load all persisted filter settings once on mount.
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getSetting(db, MIN_KEY),
      getSetting(db, MAX_KEY),
      getSetting(db, NAME_KEY),
      getSetting(db, FOLDERS_KEY),
    ])
      .then(([min, max, names, folders]) => {
        if (!cancelled)
          setFilter({
            minDurationMs: parseMs(min),
            maxDurationMs: parseMs(max),
            namePatterns: parseStringArray(names),
            ignoredFolders: parseStringArray(folders),
          });
      })
      .catch(() => {
        // Leave EMPTY_FILTER on read failure — a broken setting must not blank the library.
      });
    return () => {
      cancelled = true;
    };
  }, [db]);

  const persistMs = useCallback(
    (key: string, ms: number | null) => void setSetting(db, key, ms == null ? '' : String(ms)),
    [db],
  );
  const persistArr = useCallback(
    (key: string, arr: string[]) => void setSetting(db, key, JSON.stringify(arr)),
    [db],
  );

  const setMin = useCallback(
    (ms: number | null) => {
      setFilter((f) => ({ ...f, minDurationMs: ms }));
      persistMs(MIN_KEY, ms);
    },
    [persistMs],
  );
  const setMax = useCallback(
    (ms: number | null) => {
      setFilter((f) => ({ ...f, maxDurationMs: ms }));
      persistMs(MAX_KEY, ms);
    },
    [persistMs],
  );
  const addNamePattern = useCallback(
    (pattern: string) => {
      const p = pattern.trim();
      if (p === '') return;
      setFilter((f) => {
        if (f.namePatterns.includes(p)) return f;
        const next = [...f.namePatterns, p];
        persistArr(NAME_KEY, next);
        return { ...f, namePatterns: next };
      });
    },
    [persistArr],
  );
  const removeNamePattern = useCallback(
    (pattern: string) => {
      setFilter((f) => {
        const next = f.namePatterns.filter((x) => x !== pattern);
        persistArr(NAME_KEY, next);
        return { ...f, namePatterns: next };
      });
    },
    [persistArr],
  );
  const toggleFolder = useCallback(
    (path: string) => {
      setFilter((f) => {
        const next = f.ignoredFolders.includes(path)
          ? f.ignoredFolders.filter((x) => x !== path)
          : [...f.ignoredFolders, path];
        persistArr(FOLDERS_KEY, next);
        return { ...f, ignoredFolders: next };
      });
    },
    [persistArr],
  );

  const value = useMemo(
    () => ({ filter, setMin, setMax, addNamePattern, removeNamePattern, toggleFolder }),
    [filter, setMin, setMax, addNamePattern, removeNamePattern, toggleFolder],
  );

  return (
    <FilterSettingsContext.Provider value={value}>
      {children}
    </FilterSettingsContext.Provider>
  );
}

export function useFilterSettings(): FilterSettings {
  const ctx = useContext(FilterSettingsContext);
  if (!ctx) throw new Error('useFilterSettings must be used within a FilterSettingsProvider');
  return ctx;
}
