import { parseBackup, toBackupJson, type Backup } from '@/backup/format';
import type { LibraryVideo } from '@/library/types';
import { collectBackup, restoreBackup } from '../backup-repo';
import { getManualGroupsMap, setManualGroup } from '../manual-groups-repo';
import { addItems, createPlaylist, getAllPlaylists, getPlaylistItems } from '../playlists-repo';
import {
  getDisplayMode, getProgressMap, getSubtitlePrefs, setDisplayMode, setSubtitlePrefs, upsertProgress,
} from '../progress-repo';
import { reconcileLibrary } from '../reconcile-repo';
import { getShowPrefs, patchShowPrefs } from '../show-prefs-repo';
import { getAllVideos } from '../videos-repo';
import { openTestDb, type TestDb } from './real-db';

const T0 = 1_700_000_000_000;

function video(id: string, filename: string, folder = '/Shows'): LibraryVideo {
  return {
    id, uri: `file://${folder}/${filename}`, filename, folder, durationMs: 1_320_000 + filename.length,
    width: 1, height: 1, thumbUri: null, createdAt: 1, modifiedAt: 1,
  };
}

const watched = (positionMs: number, lastPlayedAt: number, completed = false) => ({
  positionMs, percent: completed ? 1 : 0.5, completed, lastPlayedAt,
});

/** A phone with something of everything worth keeping. */
async function oldPhone(): Promise<{ db: TestDb; backup: Backup }> {
  const db = await openTestDb();
  await reconcileLibrary(
    db,
    [video('1', 'Show E1.mkv'), video('2', 'Show E2.mkv'), video('3', 'Show E3.mkv'), video('4', 'untouched.mkv')],
    T0,
  );
  await upsertProgress(db, '1', watched(0, T0, true));
  await upsertProgress(db, '2', watched(600_000, T0 + 1));
  await setDisplayMode(db, '2', 'crop', T0);
  await setSubtitlePrefs(db, '2', 'file:///E2.srt', 250, T0);
  await setManualGroup(db, ['2'], 'My show');
  const playlist = await createPlaylist(db, 'Later');
  await addItems(db, playlist.id, ['3', '1']);
  await patchShowPrefs(db, 'my show', { introSec: 85, introStartSec: 30, subtitle: 'off' }, T0);
  // Episode 1 has been deleted since: what was saved about it is still worth keeping.
  await reconcileLibrary(db, [video('2', 'Show E2.mkv'), video('3', 'Show E3.mkv'), video('4', 'untouched.mkv')], T0 + 2);

  const backup = await collectBackup(db, 'old-phone', T0 + 3);
  // What the next phone gets is the file, not the object.
  return { db, backup: parseBackup(toBackupJson(backup))! };
}

describe('collectBackup', () => {
  it('saves every video something is known about, and nothing else', async () => {
    const { backup } = await oldPhone();
    expect(backup).toMatchObject({ installId: 'old-phone', createdAt: T0 + 3 });
    expect(backup.videos.map((v) => v.filename).sort()).toEqual(['Show E1.mkv', 'Show E2.mkv', 'Show E3.mkv']);
    const names = backup.playlists[0].items.map((i) => backup.videos[i].filename);
    expect(names).toEqual(['Show E3.mkv', 'Show E1.mkv']);
    expect(backup.shows).toMatchObject([{ key: 'my show', prefs: { introSec: 85, introStartSec: 30, subtitle: 'off' } }]);
  });
});

describe('restoreBackup', () => {
  it('brings everything back on a new phone, where every id and folder is different', async () => {
    const { backup } = await oldPhone();
    const db = await openTestDb();
    await reconcileLibrary(db, [video('91', 'Show E1.mkv', '/New'), video('92', 'Show E2.mkv', '/New')], T0 + 10);

    const result = await restoreBackup(db, backup, T0 + 11);

    expect(result).toEqual({ videos: 2, playlists: 1, shows: 1 });
    const progress = await getProgressMap(db);
    expect(progress.get('91')).toMatchObject({ completed: true, lastPlayedAt: T0 });
    expect(progress.get('92')).toMatchObject({ positionMs: 600_000, lastPlayedAt: T0 + 1 });
    expect(await getDisplayMode(db, '92')).toBe('crop');
    expect(await getSubtitlePrefs(db, '92')).toEqual({ uri: 'file:///E2.srt', delayMs: 250 });
    expect((await getManualGroupsMap(db)).get('92')).toBe('My show');
    expect(await getShowPrefs(db, 'my show')).toMatchObject({ introSec: 85, introStartSec: 30, subtitle: 'off' });
    // E3 is not on this phone yet, so the playlist shows one video for now.
    const [playlist] = await getAllPlaylists(db);
    expect(playlist).toMatchObject({ name: 'Later', itemCount: 1 });
    expect(await getAllVideos(db)).toHaveLength(2);
  });

  it('goes by the folder when a file name does not say which show it is', async () => {
    const old = await openTestDb();
    await reconcileLibrary(old, [video('1', 'E1.mkv', '/Shows/Lost/Season 1')], T0);
    await upsertProgress(old, '1', watched(0, T0, true));
    const backup = await collectBackup(old, 'old-phone', T0);

    const db = await openTestDb();
    await reconcileLibrary(
      db, [video('91', 'E1.mkv', '/New/Lost/Season 1'), video('92', 'E1.mkv', '/New/Fringe/Season 1')], T0 + 1,
    );
    await restoreBackup(db, backup, T0 + 2);
    expect([...(await getProgressMap(db)).keys()]).toEqual(['91']);

    const other = await openTestDb();
    await reconcileLibrary(other, [video('92', 'E1.mkv', '/New/Fringe/Season 1')], T0 + 1);
    await restoreBackup(other, backup, T0 + 2);
    expect((await getProgressMap(other)).has('92')).toBe(false);
  });

  it('finishes the job when a missing file arrives later', async () => {
    const { backup } = await oldPhone();
    const db = await openTestDb();
    await restoreBackup(db, backup, T0 + 10);
    await reconcileLibrary(db, [video('93', 'Show E3.mkv', '/New'), video('91', 'Show E1.mkv', '/New')], T0 + 11);

    expect((await getProgressMap(db)).get('91')?.completed).toBe(true);
    const [playlist] = await getAllPlaylists(db);
    expect((await getPlaylistItems(db, playlist.id)).map((i) => i.videoId)).toEqual(['93', '91']);
  });

  it('changes nothing the second time', async () => {
    const { backup } = await oldPhone();
    const db = await openTestDb();
    await reconcileLibrary(db, [video('92', 'Show E2.mkv', '/New')], T0 + 10);
    await restoreBackup(db, backup, T0 + 11);
    db.writes.length = 0;
    expect(await restoreBackup(db, backup, T0 + 12)).toEqual({ videos: 0, playlists: 0, shows: 0 });
    expect(db.writes).toEqual([]);
  });

  it('never takes anything away from what is already on the phone', async () => {
    const { backup } = await oldPhone();
    const db = await openTestDb();
    await reconcileLibrary(
      db, [video('91', 'Show E1.mkv'), video('92', 'Show E2.mkv'), video('95', 'other.mkv')], T0 + 10,
    );
    await upsertProgress(db, '91', watched(5_000, T0 + 20));
    await upsertProgress(db, '92', watched(900_000, T0 + 20));
    await setManualGroup(db, ['92'], 'New name');
    const mine = await createPlaylist(db, 'later');
    await addItems(db, mine.id, ['95', '91']);
    await patchShowPrefs(db, 'my show', { introSec: 40, rate: 1.5 }, T0 + 20);

    await restoreBackup(db, backup, T0 + 30);

    const progress = await getProgressMap(db);
    // The newer position stays; "watched" from the backup is added to it.
    expect(progress.get('91')).toMatchObject({ positionMs: 5_000, completed: true });
    expect(progress.get('92')).toMatchObject({ positionMs: 900_000 });
    expect((await getManualGroupsMap(db)).get('92')).toBe('New name');
    const playlists = await getAllPlaylists(db);
    expect(playlists).toHaveLength(1);
    const items = (await getPlaylistItems(db, mine.id)).map((i) => i.videoId);
    expect(items.slice(0, 2)).toEqual(['95', '91']);
    expect(items).toHaveLength(3);
    // The intro mark is one setting: this phone's length must not get the backup's start.
    expect(await getShowPrefs(db, 'my show')).toMatchObject({
      introSec: 40, introStartSec: null, rate: 1.5, subtitle: 'off',
    });
  });

  it('keeps the place in the backup when a video was only opened for a moment since', async () => {
    const { backup } = await oldPhone();
    const db = await openTestDb();
    await reconcileLibrary(
      db, [video('91', 'Show E1.mkv'), video('92', 'Show E2.mkv')], T0 + 10,
    );
    // Two seconds of one video with a subtitle picked, and another marked as watched.
    await upsertProgress(db, '92', watched(2_000, T0 + 20));
    await setSubtitlePrefs(db, '92', 'file:///new.srt', 0, T0 + 20);
    await upsertProgress(db, '91', watched(0, T0 + 20, true));

    await restoreBackup(db, backup, T0 + 30);

    const progress = await getProgressMap(db);
    expect(progress.get('92')).toEqual({
      positionMs: 600_000, percent: 0.5, completed: false, lastPlayedAt: T0 + 20,
    });
    expect((await getSubtitlePrefs(db, '92')).uri).toBe('file:///new.srt');
    expect(progress.get('91')).toEqual(watched(0, T0 + 20, true));

    db.writes.length = 0;
    expect(await restoreBackup(db, backup, T0 + 40)).toMatchObject({ videos: 0 });
    expect(db.writes).toEqual([]);
  });

  it('takes the backup when it is the newer of the two', async () => {
    const { backup } = await oldPhone();
    const db = await openTestDb();
    await reconcileLibrary(db, [video('92', 'Show E2.mkv')], T0 - 20);
    await upsertProgress(db, '92', watched(1_000, T0 - 10, true));
    await restoreBackup(db, backup, T0 + 30);
    expect((await getProgressMap(db)).get('92')).toMatchObject({
      positionMs: 600_000, completed: true, lastPlayedAt: T0 + 1,
    });
  });
});
