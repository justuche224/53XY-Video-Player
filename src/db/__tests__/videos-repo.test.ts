import type { LibraryVideo } from '@/library/types';
import { reconcileLibrary } from '../reconcile-repo';
import { getAllVideos } from '../videos-repo';
import { openTestDb } from './real-db';

describe('saved videos', () => {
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

  it('sets the first-seen timestamp on insert and preserves it on conflict', async () => {
    const db = await openTestDb();
    await reconcileLibrary(db, [video], 999);
    expect(await getAllVideos(db)).toEqual([{ ...video, firstSeenAt: 999 }]);

    await reconcileLibrary(db, [{ ...video, modifiedAt: 5 }], 2_000);
    expect(await getAllVideos(db)).toEqual([{ ...video, modifiedAt: 5, firstSeenAt: 999 }]);
  });

  it('leaves out files that are gone', async () => {
    const db = await openTestDb();
    await reconcileLibrary(db, [video], 999);
    await reconcileLibrary(db, [], 1_000);
    expect(await getAllVideos(db)).toEqual([]);
  });
});
