import type { SQLiteDatabase } from 'expo-sqlite';

import { collectBackup, restoreBackup, type RestoreResult } from '@/db/backup-repo';
import { getSetting, setSetting } from '@/db/settings-repo';
import type { Backup } from './format';
import { readBackupFile, writeBackupFile } from './storage';

export const BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

const INSTALL_ID_KEY = 'backup.installId';
const LAST_BACKUP_KEY = 'backup.lastAt';

/** Names this installation's database, so its backups can be told from an older one's. */
export async function getInstallId(db: SQLiteDatabase): Promise<string> {
  const saved = await getSetting(db, INSTALL_ID_KEY);
  if (saved) return saved;
  const row = await db.getFirstAsync<{ id: string }>('SELECT lower(hex(randomblob(16))) AS id');
  await setSetting(db, INSTALL_ID_KEY, row!.id);
  return row!.id;
}

async function save(db: SQLiteDatabase, backup: Backup): Promise<void> {
  writeBackupFile(backup);
  await setSetting(db, LAST_BACKUP_KEY, String(backup.createdAt));
}

export async function backUpNow(db: SQLiteDatabase, nowMs: number): Promise<Backup> {
  const backup = await collectBackup(db, await getInstallId(db), nowMs);
  await save(db, backup);
  return backup;
}

/**
 * The daily backup. Only ever replaces a file this installation wrote: right
 * after a reinstall the library is empty and the file is the only copy of
 * everything, so it waits there until the user restores or replaces it.
 */
export async function backUpIfDue(db: SQLiteDatabase, nowMs: number): Promise<void> {
  const last = Number(await getSetting(db, LAST_BACKUP_KEY)) || 0;
  if (nowMs - last < BACKUP_INTERVAL_MS) return;

  const installId = await getInstallId(db);
  const file = readBackupFile();
  if (file.kind === 'unreadable') return;
  if (file.kind === 'found' && file.backup.installId !== installId) return;

  const backup = await collectBackup(db, installId, nowMs);
  if (backup.videos.length + backup.playlists.length + backup.shows.length === 0) return;
  await save(db, backup);
}

export async function restoreFromFile(db: SQLiteDatabase, nowMs: number): Promise<RestoreResult> {
  const file = readBackupFile();
  if (file.kind !== 'found') throw new Error('There is no readable backup');
  const result = await restoreBackup(db, file.backup, nowMs);
  // The library now holds everything the file did, so daily backups may take
  // the file over. Failing to write it does not undo the restore.
  await backUpNow(db, nowMs).catch((error) => {
    console.warn('[backup] could not update the backup after restoring:', error);
  });
  return result;
}

export function describeRestore({ videos, playlists, shows }: RestoreResult): string {
  const parts = [
    count(videos, 'video'),
    count(playlists, 'playlist'),
    count(shows, 'show'),
  ].filter((part) => part !== null);
  return parts.length > 0 ? `Restored ${parts.join(', ')}` : 'Everything in the backup is already here';
}

function count(n: number, noun: string): string | null {
  return n === 0 ? null : `${n} ${noun}${n === 1 ? '' : 's'}`;
}
