import * as Application from 'expo-application';
import { Directory, File } from 'expo-file-system';

import { ensureChildDirectory, EXTERNAL_STORAGE_ROOT, replaceJsonFile } from '@/lib/shared-files';
import { parseBackup, toBackupJson, type Backup } from './format';

// Shared storage, next to Moments, so it survives an uninstall and can be
// copied to another phone. Needs All files access, like Moments.
const FOLDER = '53XY';

/** The dev and preview apps are installed next to the real one, each with a library of its own. */
function backupFilename(): string {
  const variant = Application.applicationId?.match(/\.(dev|preview)$/)?.[1];
  return variant === undefined ? 'library-backup.json' : `library-backup-${variant}.json`;
}

export type BackupFile =
  | { kind: 'none' }
  | { kind: 'unreadable' }
  | { kind: 'found'; backup: Backup };

export function readBackupFile(): BackupFile {
  const file = new File(EXTERNAL_STORAGE_ROOT, FOLDER, backupFilename());
  if (!file.exists) return { kind: 'none' };
  try {
    const backup = parseBackup(file.textSync());
    return backup ? { kind: 'found', backup } : { kind: 'unreadable' };
  } catch (error) {
    console.warn('[backup] could not read the backup file:', error);
    return { kind: 'unreadable' };
  }
}

export function writeBackupFile(backup: Backup): void {
  const folder = ensureChildDirectory(new Directory(EXTERNAL_STORAGE_ROOT), FOLDER);
  replaceJsonFile(folder, backupFilename(), toBackupJson(backup));
}
