import { Directory, File } from 'expo-file-system';

/** The always-present volume root that the app's shared 53XY folder hangs off. */
export const EXTERNAL_STORAGE_ROOT = 'file:///storage/emulated/0';

/**
 * Creates `name` under `parent` if it isn't already there, and returns the
 * child directory either way.
 *
 * expo-file-system decides Android permission for a path outside the app
 * sandbox by calling `java.io.File(path).canRead()/canWrite()` — which is
 * false for a path that does not exist yet, and `MANAGE_EXTERNAL_STORAGE`
 * does not change that. So calling `.create()`/`.exists` on the not-yet-
 * created child itself always fails; creating it through the PARENT (which
 * does exist) is what actually works, including on a fresh install where
 * none of this exists yet.
 */
export function ensureChildDirectory(parent: Directory, name: string): Directory {
  const child = new Directory(parent, name);
  return child.exists ? child : parent.createDirectory(name);
}

/** Same reasoning as `ensureChildDirectory`, for a file instead of a directory. */
export function ensureChildFile(parent: Directory, name: string, mimeType: string | null): File {
  const child = new File(parent, name);
  return child.exists ? child : parent.createFile(name, mimeType);
}

/**
 * Writes a JSON file so that a crash halfway leaves the previous one intact:
 * the text goes to a temporary file, which then takes the real one's place.
 */
export function replaceJsonFile(directory: Directory, name: string, json: string): void {
  const tmp = ensureChildFile(directory, `${name}.tmp`, 'application/json');
  tmp.write(json);
  const dest = ensureChildFile(directory, name, 'application/json');
  tmp.moveSync(dest, { overwrite: true });
}
