export function parseExternalVideoIntent(
  url: string | null | undefined,
): { uri: string; title: string } | null {
  if (!url || !/^(content|file):\/\//.test(url)) return null;

  const location = url.split(/[?#]/, 1)[0];
  const pathStart = location.indexOf('/', location.indexOf('://') + 3);
  const segment = pathStart === -1 ? '' : location.slice(location.lastIndexOf('/') + 1);
  let title = 'External video';
  try {
    const decoded = decodeURIComponent(segment).trim();
    // SAF document IDs may contain an encoded path or just a provider row ID.
    if (!/^(?:[a-z][\w-]*:)?\d+$/i.test(decoded)) {
      title = decoded.slice(decoded.lastIndexOf('/') + 1).trim() || title;
    }
  } catch {
    // Keep the generic title when a provider sends malformed escapes.
  }
  return { uri: url, title };
}

/**
 * True when a navigation route (as returned by the container ref's
 * `getCurrentRoute()`) is the player opened from an external "Open with"
 * intent. Read from the container rather than `usePathname()`: the container
 * state updates synchronously on dispatch, while expo-router's route info only
 * catches up in a post-commit effect.
 */
export function isExternalPlayerRoute(
  route: { name?: string; params?: object } | null | undefined,
): boolean {
  if (!route || route.name !== 'player') return false;
  const params = route.params as { external?: unknown } | undefined;
  return params?.external === '1';
}
