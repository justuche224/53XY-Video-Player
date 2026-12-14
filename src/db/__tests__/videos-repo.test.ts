import type { SQLiteDatabase } from 'expo-sqlite';

import type { LibraryVideo } from '@/library/types';
import { upsertVideos } from '../videos-repo';

describe('upsertVideos', () => {
  it('sets the first-seen timestamp on insert and preserves it on conflict', async () => {
    const video: LibraryVideo = {
      id: 'v1',
      uri: 'file:///Movies/episode.mkv',
      filename: 'episode.mkv',
      durationMs: null,
      width: null,
      height: null,
      folder: '/Movies',
      thumbUri: null,
      createdAt: null,
      modifiedAt: null,
    };
    const runAsync = jest.fn<void, [string, unknown[]]>();
    const db = {
      runAsync,
      async withTransactionAsync(task: () => Promise<void>) {
        await task();
      },
    } as unknown as SQLiteDatabase;

    await upsertVideos(db, [video], 999);

    expect(runAsync).toHaveBeenCalledTimes(1);
    const [sql, params] = runAsync.mock.calls[0];
    expect(sql).toMatch(/INSERT INTO videos\s*\([^)]*\bfirst_seen_at\b[^)]*\)/);
    expect(params.at(-1)).toBe(999);
    const updateClause = sql.split(/ON CONFLICT\s*\(id\)\s*DO UPDATE SET/i)[1];
    expect(updateClause).toBeDefined();
    expect(updateClause).not.toContain('first_seen_at');
  });
});
