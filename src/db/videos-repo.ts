import type { SQLiteDatabase } from 'expo-sqlite';

import type { LibraryVideo } from '@/library/types';
import { fromVideoRow, type VideoRow } from './video-row';

/** Videos on the phone as of the last scan. Files that are gone stay out (see reconcile-repo). */
export async function getAllVideos(db: SQLiteDatabase): Promise<LibraryVideo[]> {
  const rows = await db.getAllAsync<VideoRow>('SELECT * FROM videos WHERE missing_since IS NULL');
  return rows.map(fromVideoRow);
}

/** Files the library still remembers but no longer finds on the phone. */
export async function getGoneVideos(db: SQLiteDatabase): Promise<LibraryVideo[]> {
  const rows = await db.getAllAsync<VideoRow>('SELECT * FROM videos WHERE missing_since IS NOT NULL');
  return rows.map(fromVideoRow);
}
