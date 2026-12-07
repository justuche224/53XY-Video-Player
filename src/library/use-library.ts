import { useLibraryData } from './library-provider';
import type { Group } from './types';

export interface LibraryState {
  status: 'loading' | 'ready' | 'denied' | 'needs-permission' | 'error';
  refreshing: boolean;
  groups: Group[];
  error?: string;
}

/**
 * Thin consumer of the shared {@link useLibraryData} cache: returns the
 * pre-filtered, pre-grouped list computed once in LibraryProvider.
 */
export function useLibrary(mode: 'name' | 'folder'): LibraryState {
  const { groupsByName, groupsByFolder, status, refreshing, error } = useLibraryData();
  const groups = mode === 'name' ? groupsByName : groupsByFolder;
  return { status, refreshing, groups, error };
}
