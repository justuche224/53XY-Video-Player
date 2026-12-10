import { useSQLiteContext } from 'expo-sqlite';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { getSetting, setSetting } from '@/db/settings-repo';
import { EMPTY_FILTER, type FolderFilterMode, type LibraryFilter } from './filter-videos';

const MIN_KEY = 'filter.minDurationMs';
const MAX_KEY = 'filter.maxDurationMs';
const NAME_KEY = 'filter.namePatterns';
const FOLDERS_KEY = 'filter.ignoredFolders';
const FOLDER_MODE_KEY = 'filter.folderMode';

interface FilterSettings {
  filter: LibraryFilter;
  setMin: (ms: number | null) => void;
  setMax: (ms: number | null) => void;
  addNamePattern: (pattern: string) => void;
  removeNamePattern: (pattern: string) => void;
  setFolderMode: (mode: FolderFilterMode) => void;
  applyPreset: (minDurationMs: number | null, maxDurationMs: number | null) => void;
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
  // Synchronous mirror of `filter`, so back-to-back edits in the same tick
  // compute `next` from the latest value and persistence can run outside the
  // (possibly double-invoked) state updater.
  const filterRef = useRef<LibraryFilter>(EMPTY_FILTER);
  // Bumped on every user edit; the mount-time load only applies if no edit
  // happened while it was in flight, so a slow read can't clobber a change.
  const editVersionRef = useRef(0);

  const commit = useCallback((next: LibraryFilter) => {
    filterRef.current = next;
    editVersionRef.current += 1;
    setFilter(next);
  }, []);

  // Load all persisted filter settings once on mount.
  useEffect(() => {
    let cancelled = false;
    const loadVersion = editVersionRef.current;
    Promise.all([
      getSetting(db, MIN_KEY),
      getSetting(db, MAX_KEY),
      getSetting(db, NAME_KEY),
      getSetting(db, FOLDERS_KEY),
      getSetting(db, FOLDER_MODE_KEY),
    ])
      .then(([min, max, names, folders, folderMode]) => {
        if (cancelled || editVersionRef.current !== loadVersion) return;
        const loaded: LibraryFilter = {
          minDurationMs: parseMs(min),
          maxDurationMs: parseMs(max),
          namePatterns: parseStringArray(names),
          ignoredFolders: parseStringArray(folders),
          folderMode: folderMode === 'include' ? 'include' : 'exclude',
        };
        filterRef.current = loaded;
        setFilter(loaded);
      })
      .catch(() => {
        // Leave EMPTY_FILTER on read failure — a broken setting must not blank the library.
      });
    return () => {
      cancelled = true;
    };
  }, [db]);

  const persistMs = useCallback(
    (key: string, ms: number | null) => {
      setSetting(db, key, ms == null ? '' : String(ms)).catch((e) =>
        console.warn('[filter-settings] persist failed:', e),
      );
    },
    [db],
  );
  const persistArr = useCallback(
    (key: string, arr: string[]) => {
      setSetting(db, key, JSON.stringify(arr)).catch((e) =>
        console.warn('[filter-settings] persist failed:', e),
      );
    },
    [db],
  );

  const setMin = useCallback(
    (ms: number | null) => {
      commit({ ...filterRef.current, minDurationMs: ms });
      persistMs(MIN_KEY, ms);
    },
    [commit, persistMs],
  );
  const setMax = useCallback(
    (ms: number | null) => {
      commit({ ...filterRef.current, maxDurationMs: ms });
      persistMs(MAX_KEY, ms);
    },
    [commit, persistMs],
  );
  const applyPreset = useCallback(
    (minDurationMs: number | null, maxDurationMs: number | null) => {
      commit({ ...filterRef.current, minDurationMs, maxDurationMs });
      db.runAsync(
        'INSERT INTO settings (key, value) VALUES (?, ?), (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        [MIN_KEY, minDurationMs == null ? '' : String(minDurationMs),
          MAX_KEY, maxDurationMs == null ? '' : String(maxDurationMs)],
      ).catch((e) => console.warn('[filter-settings] persist failed:', e));
    },
    [commit, db],
  );
  const setFolderMode = useCallback(
    (folderMode: FolderFilterMode) => {
      commit({ ...filterRef.current, folderMode });
      setSetting(db, FOLDER_MODE_KEY, folderMode).catch((e) =>
        console.warn('[filter-settings] persist failed:', e),
      );
    },
    [commit, db],
  );
  const addNamePattern = useCallback(
    (pattern: string) => {
      const p = pattern.trim();
      if (p === '') return;
      const f = filterRef.current;
      if (f.namePatterns.includes(p)) return;
      const next = [...f.namePatterns, p];
      commit({ ...f, namePatterns: next });
      persistArr(NAME_KEY, next);
    },
    [commit, persistArr],
  );
  const removeNamePattern = useCallback(
    (pattern: string) => {
      const f = filterRef.current;
      const next = f.namePatterns.filter((x) => x !== pattern);
      commit({ ...f, namePatterns: next });
      persistArr(NAME_KEY, next);
    },
    [commit, persistArr],
  );
  const toggleFolder = useCallback(
    (path: string) => {
      const f = filterRef.current;
      const next = f.ignoredFolders.includes(path)
        ? f.ignoredFolders.filter((x) => x !== path)
        : [...f.ignoredFolders, path];
      commit({ ...f, ignoredFolders: next });
      persistArr(FOLDERS_KEY, next);
    },
    [commit, persistArr],
  );

  const value = useMemo(
    () => ({ filter, setMin, setMax, addNamePattern, removeNamePattern, toggleFolder, setFolderMode, applyPreset }),
    [filter, setMin, setMax, addNamePattern, removeNamePattern, toggleFolder, setFolderMode, applyPreset],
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
