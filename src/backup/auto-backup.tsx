import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useLibraryData } from '@/library/library-provider';
import { useMediaAccess } from '@/permissions/media-access-provider';
import { backUpIfDue } from './backup';

/** Stay out of the way of the first screen and of a video opened right away. */
const SETTLE_MS = 5_000;

/**
 * Renders nothing; runs the daily backup once the library has been scanned,
 * and again when the app comes back after being left open for a day.
 */
export function AutoBackup() {
  const db = useSQLiteContext();
  const { status, refreshing, reload } = useLibraryData();
  const { allFilesAccess } = useMediaAccess();
  const ready = allFilesAccess && status === 'ready' && !refreshing;

  useEffect(() => {
    if (!ready) return;
    const run = () => {
      backUpIfDue(db, Date.now())
        .then((caughtUp) => {
          if (caughtUp) reload();
        })
        .catch((error) => {
          console.warn('[backup] automatic backup failed:', error);
        });
    };
    const timer = setTimeout(run, SETTLE_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [db, ready, reload]);

  return null;
}
