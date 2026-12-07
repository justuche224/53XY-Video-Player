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
