import { File, FileMode } from 'expo-file-system';

/** Random access to one open file. */
export interface ByteReader {
  readonly size: number;
  /** May return fewer bytes than asked for at the end of the file. */
  read(offset: number, length: number): Uint8Array;
}

/**
 * Opens `uri` read-only for the length of `fn`. Returns null when the file
 * cannot be opened or read — callers treat that as "nothing to say about it".
 */
export function withFileBytes<T>(uri: string, fn: (reader: ByteReader) => T): T | null {
  try {
    // ReadOnly is explicit: the default mode for file:// is read-write, which
    // Android refuses for media this app does not own.
    const handle = new File(uri).open(FileMode.ReadOnly);
    try {
      return fn({
        size: handle.size ?? 0,
        read(offset, length) {
          handle.offset = offset;
          return handle.readBytes(length);
        },
      });
    } finally {
      handle.close();
    }
  } catch {
    return null;
  }
}
