import { parseExternalVideoIntent } from '@/player/external-intent';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  // ExternalIntentHandler opens these URIs after the root stack mounts.
  if (parseExternalVideoIntent(path)) return initial ? '/' : null;
  return path;
}
