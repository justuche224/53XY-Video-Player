import type { SQLiteDatabase } from 'expo-sqlite';
import { Directory, File } from 'expo-file-system';

import { deleteMoments, getMoments, insertMomentsIgnore } from '@/db/moments-repo';
import { pLimit } from '@/lib/p-limit';
import { normalizeDirUri } from './moments-dir';
import { mergeManifest, missingFromDb } from './restore-moments';
import { deleteFrame, ensureMomentsDir, readManifest, writeManifest } from './storage';

const manifestQueue = pLimit(1);

function makeFrameExists(dir: string): (uri: string) => boolean {
  const normalizedDir = normalizeDirUri(dir);
  let knownUris: Set<string> | null = null;
  try {
    const entries = new Directory(dir).list();
    knownUris = new Set(entries.map((entry) => normalizeDirUri(entry.uri)));
  } catch {
    knownUris = null;
  }

  return (uri: string): boolean => {
    if (knownUris) {
      const normalized = normalizeDirUri(uri);
      if (normalized.startsWith(`${normalizedDir}/`) && !normalized.slice(normalizedDir.length + 1).includes('/')) {
        return knownUris.has(normalized);
      }
    }
    try {
      return new File(uri).exists;
    } catch {
      return false;
    }
  };
}

/**
 * Rewrites moments.json as the merge of the database with whatever is
 * currently on disk, instead of overwriting it from the database alone.
 *
 * This is the one write every "routine" caller — capture, migration, note
 * edits, and per-moment deletes — should use. An unconditional
 * `writeManifest(dir, await getMoments(db))` can erase a manifest-only entry
 * the database has never seen (e.g. the rest of a backup right after a
 * reinstall) as a side effect of an unrelated write; merging means a
 * manifest-only entry only ever disappears when its frame file is actually
 * gone. See `mergeManifest`'s doc comment for the full reasoning.
 *
 * `clearAllMoments` is the deliberate exception: it is an explicit "delete
 * everything" and writes `[]` directly.
 */
export function syncManifest(db: SQLiteDatabase): Promise<void> {
  return manifestQueue(async () => {
    const dir = ensureMomentsDir();
    const dbMoments = await getMoments(db);
    const manifestMoments = readManifest(dir);
    writeManifest(dir, mergeManifest(dbMoments, manifestMoments, makeFrameExists(dir)));
  });
}

/**
 * How many manifest entries the database is missing.
 *
 * Not gated on the table being empty: restore now merges — it only inserts
 * what is missing — so it is safe (and exactly what a user who captured once
 * before ever restoring needs) to offer a restore alongside existing rows.
 */
export async function pendingRestoreCount(db: SQLiteDatabase): Promise<number> {
  try {
    const dir = ensureMomentsDir();
    const existing = await getMoments(db);
    return missingFromDb(readManifest(dir), existing, makeFrameExists(dir)).length;
  } catch (e) {
    console.warn('[moments] could not check for a restorable manifest:', e);
    return 0;
  }
}

/**
 * Inserts whatever manifest entries the database is missing. Returns how many
 * were restored.
 *
 * Deliberately additive, not a replace: a table that already has rows (e.g.
 * because the user captured a moment before ever visiting the Moments tab
 * after a reinstall) must not be wiped and rebuilt from the manifest — that
 * would destroy the very row `pendingRestoreCount` is now happy to restore
 * alongside.
 */
export function restoreMomentsFromManifest(db: SQLiteDatabase): Promise<number> {
  return manifestQueue(async () => {
    const dir = ensureMomentsDir();
    const existing = await getMoments(db);
    const missing = missingFromDb(readManifest(dir), existing, makeFrameExists(dir));
    if (missing.length === 0) return 0;

    await insertMomentsIgnore(db, missing);

    // Rewrite from the resulting database state, so the manifest stops
    // advertising entries whose frames were missing.
    try {
      writeManifest(dir, await getMoments(db));
    } catch (e) {
      console.warn('[moments] restored but could not rewrite the manifest:', e);
    }
    return missing.length;
  });
}

/**
 * Delete every moment: rows first, then frames, then the manifest — the same
 * order the per-moment deletes use, so a failure leaves leaked files rather
 * than rows pointing at deleted ones.
 */
export function clearAllMoments(db: SQLiteDatabase): Promise<void> {
  return manifestQueue(async () => {
    const all = await getMoments(db);
    await deleteMoments(db, all.map((m) => m.id));
    for (const moment of all) deleteFrame(moment.frameUri);
    try {
      writeManifest(ensureMomentsDir(), []);
    } catch (e) {
      console.warn('[moments] cleared moments but could not rewrite the manifest:', e);
    }
  });
}
