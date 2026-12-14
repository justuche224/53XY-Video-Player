import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';

import {
  EMPTY_SHOW_PREFS,
  clearShowPrefs,
  getShowPrefs,
  incrementCreditsNudges,
  patchShowPrefs,
  type ShowPrefs,
  type ShowPrefsPatch,
} from '@/db/show-prefs-repo';

type UpdatePrefs = (prefs: ShowPrefs) => ShowPrefs;

export function useShowPrefs(showKey: string | null): {
  prefs: ShowPrefs;
  loadedKey: string | null;
  patch: (patch: ShowPrefsPatch) => void;
  clearAll: () => void;
  bumpNudge: () => void;
} {
  const db = useSQLiteContext();
  const scope = useMemo(() => ({ db, showKey }), [db, showKey]);
  const [state, setState] = useState<{
    scope: typeof scope;
    prefs: ShowPrefs | null;
    pending: UpdatePrefs[];
  }>();

  useEffect(() => {
    if (showKey === null) return;
    let cancelled = false;

    getShowPrefs(db, showKey)
      .catch(() => EMPTY_SHOW_PREFS)
      .then((prefs) => {
        if (cancelled) return;
        setState((prev) => ({
          scope,
          // Replay choices made while the read was pending over the stored row.
          prefs: prev?.scope === scope
            ? prev.pending.reduce((current, update) => update(current), prefs)
            : prefs,
          pending: [],
        }));
      });

    return () => { cancelled = true; };
  }, [db, showKey, scope]);

  const updatePrefs = useCallback((update: UpdatePrefs) => {
    setState((prev) => {
      if (prev?.scope !== scope) return { scope, prefs: null, pending: [update] };
      if (prev.prefs === null) return { ...prev, pending: [...prev.pending, update] };
      return { ...prev, prefs: update(prev.prefs) };
    });
  }, [scope]);

  const patch = useCallback((patch: ShowPrefsPatch) => {
    if (showKey === null) return;
    const fields = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
    updatePrefs((prefs) => ({ ...prefs, ...fields }));
    patchShowPrefs(db, showKey, patch, Date.now()).catch(() => {});
  }, [db, showKey, updatePrefs]);

  const clearAll = useCallback(() => {
    if (showKey === null) return;
    updatePrefs(() => EMPTY_SHOW_PREFS);
    clearShowPrefs(db, showKey).catch(() => {});
  }, [db, showKey, updatePrefs]);

  const bumpNudge = useCallback(() => {
    if (showKey === null) return;
    updatePrefs((prefs) => ({ ...prefs, creditsNudges: prefs.creditsNudges + 1 }));
    incrementCreditsNudges(db, showKey, Date.now()).catch(() => {});
  }, [db, showKey, updatePrefs]);

  const prefs = state?.scope === scope ? state.prefs : null;
  return { prefs: prefs ?? EMPTY_SHOW_PREFS, loadedKey: prefs === null ? null : showKey, patch, clearAll, bumpNudge };
}
