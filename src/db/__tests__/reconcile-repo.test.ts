import type { LibraryVideo } from '@/library/types';
import { getManualGroupsMap, setManualGroup } from '../manual-groups-repo';
import { getMomentsForVideo, insertMoment } from '../moments-repo';
import { addItems, createPlaylist, getAllPlaylists, getPlaylistItems } from '../playlists-repo';
import { getDisplayMode, getProgressMap, setDisplayMode, upsertProgress } from '../progress-repo';
import { reconcileLibrary } from '../reconcile-repo';
import { getThumbStates, setThumbResult } from '../thumbs-repo';
import { getAllVideos } from '../videos-repo';
import { openTestDb, type TestDb } from './real-db';

const DAY = 24 * 60 * 60 * 1000;
const T0 = 1_700_000_000_000;

function video(id: string, filename: string, extra: Partial<LibraryVideo> = {}): LibraryVideo {
  const folder = extra.folder ?? '/storage/emulated/0/Shows';
  return {
    id,
    uri: `file://${folder}/${filename}`,
    filename,
    durationMs: 1_320_000,
    width: 1920,
    height: 1080,
    folder,
    thumbUri: null,
    createdAt: 1,
    modifiedAt: 1,
    ...extra,
  };
}

function progress(positionMs: number, lastPlayedAt: number, completed = false) {
  return { positionMs, percent: completed ? 1 : 0.5, completed, lastPlayedAt };
}

const ids = (videos: LibraryVideo[]) => videos.map((v) => v.id).sort();

describe('reconcileLibrary', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openTestDb();
  });

  it('keeps everything saved about a file that disappears and comes back', async () => {
    const a = video('1', 'Show S01E01.mkv');
    await reconcileLibrary(db, [a], T0);
    await upsertProgress(db, '1', progress(600_000, T0));
    const playlist = await createPlaylist(db, 'Later');
    await addItems(db, playlist.id, ['1']);
    await setManualGroup(db, ['1'], 'My show');

    await reconcileLibrary(db, [], T0 + 1);
    expect(await getAllVideos(db)).toEqual([]);
    expect((await getAllPlaylists(db))[0].itemCount).toBe(0);
    expect((await getProgressMap(db)).get('1')?.positionMs).toBe(600_000);

    await reconcileLibrary(db, [a], T0 + 2);
    expect(ids(await getAllVideos(db))).toEqual(['1']);
    expect((await getProgressMap(db)).get('1')?.positionMs).toBe(600_000);
    expect((await getAllPlaylists(db))[0].itemCount).toBe(1);
    expect((await getManualGroupsMap(db)).get('1')).toBe('My show');
  });

  it('moves everything to the new id when the same file is downloaded again', async () => {
    await reconcileLibrary(db, [video('1', 'Show S01E01.mkv')], T0);
    await upsertProgress(db, '1', progress(600_000, T0));
    await setDisplayMode(db, '1', 'crop', T0);
    const playlist = await createPlaylist(db, 'Later');
    await addItems(db, playlist.id, ['1']);
    await setManualGroup(db, ['1'], 'My show');
    await insertMoment(db, {
      id: 'm1', videoId: '1', positionMs: 5, createdAt: T0, frameUri: null, note: null,
      title: 'Show', episodeLabel: null, filename: 'Show S01E01.mkv', folder: null,
      videoUri: 'file:///old', durationMs: 1_320_000,
    });
    await reconcileLibrary(db, [], T0 + DAY);

    const again = video('77', 'Show S01E01.mkv', { durationMs: 1_320_400 });
    await reconcileLibrary(db, [again], T0 + 2 * DAY);

    const [found] = await getAllVideos(db);
    expect(found.id).toBe('77');
    expect(found.firstSeenAt).toBe(T0);
    expect((await getProgressMap(db)).get('77')).toMatchObject({ positionMs: 600_000, lastPlayedAt: T0 });
    expect(await getDisplayMode(db, '77')).toBe('crop');
    expect((await getPlaylistItems(db, playlist.id)).map((i) => i.videoId)).toEqual(['77']);
    expect((await getManualGroupsMap(db)).get('77')).toBe('My show');
    expect(await getMomentsForVideo(db, '77')).toMatchObject([{ id: 'm1', videoUri: again.uri }]);
    // Nothing is left behind under the old id.
    expect((await getProgressMap(db)).has('1')).toBe(false);
  });

  it('follows a file moved to another folder within one scan', async () => {
    await reconcileLibrary(db, [video('1', 'Movie.mkv', { folder: '/a' })], T0);
    await upsertProgress(db, '1', progress(600_000, T0));
    await reconcileLibrary(db, [video('2', 'Movie.mkv', { folder: '/b' })], T0 + 1);
    expect((await getProgressMap(db)).get('2')?.positionMs).toBe(600_000);
  });

  it('does not hand history to a different video with the same name', async () => {
    await reconcileLibrary(db, [video('1', 'S01E01.mkv', { folder: '/Show A' })], T0);
    await upsertProgress(db, '1', progress(0, T0, true));
    await reconcileLibrary(
      db,
      [
        // Same name and nearly the same length, but another show's folder.
        video('2', 'S01E01.mkv', { folder: '/Show B', durationMs: 1_320_700 }),
        // Same path, very different length.
        video('3', 'S01E01.mkv', { folder: '/Show A', durationMs: 60_000 }),
      ],
      T0 + 1,
    );
    const map = await getProgressMap(db);
    expect(map.has('2')).toBe(false);
    expect(map.has('3')).toBe(false);
    expect(map.get('1')?.completed).toBe(true);
  });

  it('leaves another copy that was already in the library alone', async () => {
    const copy = video('2', 'S01E01.mkv', { folder: '/Show B' });
    await reconcileLibrary(db, [video('1', 'S01E01.mkv', { folder: '/Show A' }), copy], T0);
    await upsertProgress(db, '1', progress(0, T0, true));
    await reconcileLibrary(db, [copy], T0 + 1);
    expect((await getProgressMap(db)).has('2')).toBe(false);
  });

  it('prefers the same folder when several new files match', async () => {
    await reconcileLibrary(db, [video('1', 'Movie.mkv', { folder: '/a' })], T0);
    await upsertProgress(db, '1', progress(600_000, T0));
    await reconcileLibrary(
      db,
      [video('2', 'Movie.mkv', { folder: '/b' }), video('3', 'Movie.mkv', { folder: '/a' })],
      T0 + 1,
    );
    const map = await getProgressMap(db);
    expect(map.has('2')).toBe(false);
    expect(map.get('3')?.positionMs).toBe(600_000);
  });

  it('keeps the newer session and the watched mark when two histories meet', async () => {
    // Two copies, both gone, one of them downloaded again.
    await reconcileLibrary(
      db,
      [video('1', 'Movie.mkv', { folder: '/a' }), video('2', 'Movie.mkv', { folder: '/b' })],
      T0,
    );
    await upsertProgress(db, '1', progress(0, T0, true));
    await upsertProgress(db, '2', progress(300_000, T0 + 5));
    await reconcileLibrary(db, [], T0 + 6);
    await reconcileLibrary(db, [video('3', 'Movie.mkv', { folder: '/a' })], T0 + 7);
    expect((await getProgressMap(db)).get('3')).toEqual({
      positionMs: 300_000, percent: 0.5, completed: true, lastPlayedAt: T0 + 5,
    });
  });

  it('follows the file, not the id, when Android shuffles its ids', async () => {
    await reconcileLibrary(
      db,
      [video('1', 'A.mkv', { durationMs: 100_000 }), video('2', 'B.mkv', { durationMs: 200_000 })],
      T0,
    );
    await upsertProgress(db, '1', progress(10_000, T0));
    await upsertProgress(db, '2', progress(20_000, T0));
    await setThumbResult(db, '1', 'file:///thumb-of-a', 0, 1);

    const result = await reconcileLibrary(
      db,
      [video('1', 'B.mkv', { durationMs: 200_000 }), video('2', 'A.mkv', { durationMs: 100_000 })],
      T0 + DAY,
    );

    const map = await getProgressMap(db);
    expect(map.get('1')?.positionMs).toBe(20_000);
    expect(map.get('2')?.positionMs).toBe(10_000);
    expect(map.size).toBe(2);
    // The picture stored under id 1 belongs to the other video now.
    expect(result.staleImageIds).toEqual(expect.arrayContaining(['1', '2']));
    expect((await getAllVideos(db)).every((v) => v.thumbUri === null)).toBe(true);
    expect((await getAllVideos(db)).every((v) => v.firstSeenAt === T0)).toBe(true);
  });

  describe('tells apart files that look alike when Android hands its ids out again', () => {
    const MINUTE = 60_000;
    /** Ids 1 and 2 trade places; the files themselves have not moved. */
    async function afterSwap(a: LibraryVideo, b: LibraryVideo) {
      await reconcileLibrary(db, [a, b], T0);
      await upsertProgress(db, '1', progress(10_000, T0));
      await upsertProgress(db, '2', progress(20_000, T0));
      await reconcileLibrary(db, [{ ...a, id: '2' }, { ...b, id: '1' }], T0 + DAY);
      const map = await getProgressMap(db);
      return { a: map.get('2')?.positionMs, b: map.get('1')?.positionMs };
    }

    it('with one name in two folders', async () => {
      const a = video('1', 'S01E01.mkv', { folder: '/Show A', modifiedAt: 10 });
      const b = video('2', 'S01E01.mkv', { folder: '/Show B', durationMs: 2_500_000, modifiedAt: 20 });
      expect(await afterSwap(a, b)).toEqual({ a: 10_000, b: 20_000 });
    });

    it('with lengths less than a second apart', async () => {
      const a = video('1', 'Show S01E01.mkv', { modifiedAt: 10 });
      const b = video('2', 'Show S01E02.mkv', { durationMs: 1_320_300, modifiedAt: 20 });
      expect(await afterSwap(a, b)).toEqual({ a: 10_000, b: 20_000 });
    });

    it('with nearly the same length and the same file time', async () => {
      const a = video('1', 'Show S01E01.mkv');
      const b = video('2', 'Show S01E02.mkv', { durationMs: 1_320_030 });
      expect(await afterSwap(a, b)).toEqual({ a: 10_000, b: 20_000 });
    });

    it('but follows a season renamed by one episode, where the ids are right', async () => {
      const season = [1, 2, 3].map((n) =>
        video(String(n), `Show S01E0${n}.mkv`, { durationMs: 22 * MINUTE + n * 30, modifiedAt: n }));
      await reconcileLibrary(db, season, T0);
      for (const n of [1, 2, 3]) await upsertProgress(db, String(n), progress(n * 10_000, T0));
      await reconcileLibrary(
        db,
        season.map((v, i) => video(v.id, `Show S01E0${i + 2}.mkv`, { durationMs: v.durationMs, modifiedAt: v.modifiedAt })),
        T0 + DAY,
      );
      const map = await getProgressMap(db);
      expect([1, 2, 3].map((n) => map.get(String(n))?.positionMs)).toEqual([10_000, 20_000, 30_000]);
    });
  });

  it('asks the folder which show it is when the name does not say', async () => {
    const episode = (id: string, folder: string) => video(id, 'S01E01.mkv', { folder });
    await reconcileLibrary(db, [episode('1', '/sdcard/Show A/Season 1')], T0);
    await upsertProgress(db, '1', progress(0, T0, true));

    // Another show's first episode, to the millisecond as long.
    await reconcileLibrary(db, [episode('2', '/sdcard/Show B/Season 1')], T0 + 1);
    expect((await getProgressMap(db)).has('2')).toBe(false);

    await reconcileLibrary(db, [episode('3', '/card/Show A/Season 1')], T0 + 2);
    expect((await getProgressMap(db)).get('3')?.completed).toBe(true);
  });

  it('starts clean when an id is reused by a file it has never seen', async () => {
    await reconcileLibrary(db, [video('1', 'A.mkv', { durationMs: 100_000 })], T0);
    await upsertProgress(db, '1', progress(10_000, T0));
    await reconcileLibrary(db, [video('1', 'New.mkv', { durationMs: 900_000 })], T0 + 1);
    expect((await getProgressMap(db)).has('1')).toBe(false);

    await reconcileLibrary(
      db,
      [video('1', 'New.mkv', { durationMs: 900_000 }), video('9', 'A.mkv', { durationMs: 100_000 })],
      T0 + 2,
    );
    expect((await getProgressMap(db)).get('9')?.positionMs).toBe(10_000);
  });

  it('treats a rename or a re-encode as the same file', async () => {
    await reconcileLibrary(db, [video('1', 'a.mkv'), video('2', 'b.mkv')], T0);
    await upsertProgress(db, '1', progress(10_000, T0));
    await upsertProgress(db, '2', progress(20_000, T0));
    await reconcileLibrary(
      db,
      [video('1', 'renamed.mkv'), video('2', 'b.mkv', { durationMs: 1_000 })],
      T0 + 1,
    );
    // Some apps set the file's time when they rename it.
    await reconcileLibrary(
      db,
      [video('1', 'renamed again.mkv', { modifiedAt: 2 }), video('2', 'b.mkv', { durationMs: 1_000 })],
      T0 + 2,
    );
    const map = await getProgressMap(db);
    expect(map.get('1')?.positionMs).toBe(10_000);
    expect(map.get('2')?.positionMs).toBe(20_000);
  });

  it('forgets a missing file after 30 days only if nothing was saved about it', async () => {
    await reconcileLibrary(db, [video('1', 'watched.mkv'), video('2', 'never-opened.mkv')], T0);
    await upsertProgress(db, '1', progress(10_000, T0));
    await reconcileLibrary(db, [], T0 + DAY);
    const rows = () => db.getAllAsync<{ id: string }>('SELECT id FROM videos ORDER BY id');

    await reconcileLibrary(db, [], T0 + 30 * DAY);
    expect(await rows()).toEqual([{ id: '1' }, { id: '2' }]);
    await reconcileLibrary(db, [], T0 + 31 * DAY);
    expect(await rows()).toEqual([{ id: '1' }]);
  });

  it('leaves missing files out of the thumbnail sweep and drops their pictures', async () => {
    await reconcileLibrary(db, [video('1', 'a.mkv')], T0);
    await setThumbResult(db, '1', 'file:///thumb', 0, 3);
    const result = await reconcileLibrary(db, [], T0 + 1);
    expect(result.staleImageIds).toEqual(['1']);
    expect((await getThumbStates(db)).size).toBe(0);

    // Back again: the old picture is gone, so it must not claim to have one.
    await reconcileLibrary(db, [video('1', 'a.mkv')], T0 + 2);
    expect((await getThumbStates(db)).get('1')).toMatchObject({ uri: null, version: 0 });
  });

  it('writes nothing when nothing changed', async () => {
    const library = [video('1', 'a.mkv'), video('2', 'b.mkv')];
    await reconcileLibrary(db, library, T0);
    db.writes.length = 0;
    const result = await reconcileLibrary(db, library, T0 + 1);
    expect(db.writes).toEqual([]);
    expect(result.staleImageIds).toEqual([]);
  });

  it('keeps the thumbnail of a file that only changed in size or date', async () => {
    await reconcileLibrary(db, [video('1', 'a.mkv')], T0);
    await setThumbResult(db, '1', 'file:///thumb', 0, 3);
    await reconcileLibrary(db, [video('1', 'a.mkv', { modifiedAt: 2 })], T0 + 1);
    const [found] = await getAllVideos(db);
    expect(found).toMatchObject({ modifiedAt: 2, thumbUri: 'file:///thumb', firstSeenAt: T0 });
  });
});
