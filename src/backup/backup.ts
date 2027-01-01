import type { SQLiteDatabase } from 'expo-sqlite';

import { collectBackup, restoreBackup, type RestoreResult } from '@/db/backup-repo';
import { getSetting, setSetting } from '@/db/settings-repo';
import type { Backup } from './format';
import { readBackupFile, writeBackupFile, type BackupFile } from './storage';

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

async function lastBackupAt(db: SQLiteDatabase): Promise<number> {
  return Number(await getSetting(db, LAST_BACKUP_KEY)) || 0;
}

async function save(db: SQLiteDatabase, backup: Backup): Promise<void> {
  const before = await lastBackupAt(db);
  // Noted first: killed in between, the file must not look newer than the library.
  await setSetting(db, LAST_BACKUP_KEY, String(backup.createdAt));
  try {
    writeBackupFile(backup);
  } catch (error) {
    await setSetting(db, LAST_BACKUP_KEY, String(before));
    throw error;
  }
}

/**
 * Android backs app data up by itself, and after a reinstall it can put back a
 * copy of this database that is older than the file. What happened in between
 * is only in the file then, so the library takes it back before replacing it.
 */
async function catchUp(
  db: SQLiteDatabase,
  file: BackupFile,
  installId: string,
  nowMs: number,
): Promise<boolean> {
  if (file.kind !== 'found' || file.backup.installId !== installId) return false;
  if (file.backup.createdAt <= (await lastBackupAt(db))) return false;
  await restoreBackup(db, file.backup, nowMs);
  return true;
}

export async function backUpNow(
  db: SQLiteDatabase,
  nowMs: number,
): Promise<{ backup: Backup; caughtUp: boolean }> {
  const installId = await getInstallId(db);
  const caughtUp = await catchUp(db, readBackupFile(), installId, nowMs);
  const backup = await collectBackup(db, installId, nowMs);
  await save(db, backup);
  return { backup, caughtUp };
}

/**
 * The daily backup. Only ever replaces a file this installation wrote: right
 * after a reinstall the library is empty and the file is the only copy of
 * everything, so it waits there until the user restores or replaces it.
 * True when the library changed because it had to catch up first.
 */
export async function backUpIfDue(db: SQLiteDatabase, nowMs: number): Promise<boolean> {
  if (nowMs - (await lastBackupAt(db)) < BACKUP_INTERVAL_MS) return false;

  const installId = await getInstallId(db);
  const file = readBackupFile();
  if (file.kind === 'unreadable') return false;
  if (file.kind === 'found' && file.backup.installId !== installId) return false;

  const caughtUp = await catchUp(db, file, installId, nowMs);
  const backup = await collectBackup(db, installId, nowMs);
  if (backup.videos.length + backup.playlists.length + backup.shows.length > 0) await save(db, backup);
  return caughtUp;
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
