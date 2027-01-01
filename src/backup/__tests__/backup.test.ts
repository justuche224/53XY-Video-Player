import { deleteProgressByIds, getProgressMap, upsertProgress } from '@/db/progress-repo';
import { openTestDb, type TestDb } from '@/db/__tests__/real-db';
import { reconcileLibrary } from '@/db/reconcile-repo';
import { setSetting } from '@/db/settings-repo';
import type { LibraryVideo } from '@/library/types';
import { BACKUP_INTERVAL_MS, backUpIfDue, backUpNow, describeRestore, getInstallId, restoreFromFile } from '../backup';
import type { Backup } from '../format';
import type { BackupFile } from '../storage';

let mockFile: BackupFile = { kind: 'none' };
let mockWriteFails = false;
let mockAfterWrite = () => {};
jest.mock('../storage', () => ({
  readBackupFile: () => mockFile,
  writeBackupFile: (backup: Backup) => {
    if (mockWriteFails) throw new Error('no access');
    mockFile = { kind: 'found', backup };
    mockAfterWrite();
  },
}));

const T0 = 1_700_000_000_000;
const video: LibraryVideo = {
  id: '1', uri: 'file:///a/a.mkv', filename: 'a.mkv', folder: '/a', durationMs: 100_000,
  width: 1, height: 1, thumbUri: null, createdAt: 1, modifiedAt: 1,
};
const entry = (lastPlayedAt: number) => ({
  positionMs: 50_000, percent: 0.5, completed: false, lastPlayedAt,
});
const savedAt = () => (mockFile.kind === 'found' ? mockFile.backup.createdAt : null);

describe('automatic backup', () => {
  let db: TestDb;
  beforeEach(async () => {
    mockFile = { kind: 'none' };
    mockWriteFails = false;
    mockAfterWrite = () => {};
    db = await openTestDb();
    await reconcileLibrary(db, [video], T0);
    await upsertProgress(db, '1', entry(T0));
  });

  it('runs once a day', async () => {
    await backUpIfDue(db, T0);
    expect(savedAt()).toBe(T0);
    await backUpIfDue(db, T0 + BACKUP_INTERVAL_MS - 1);
    expect(savedAt()).toBe(T0);
    await backUpIfDue(db, T0 + BACKUP_INTERVAL_MS);
    expect(savedAt()).toBe(T0 + BACKUP_INTERVAL_MS);
  });

  it('never replaces a backup it did not write', async () => {
    const other: BackupFile = {
      kind: 'found',
      backup: { installId: 'old-phone', createdAt: 5, videos: [], playlists: [], shows: [] },
    };
    mockFile = other;
    await backUpIfDue(db, T0);
    expect(mockFile).toBe(other);

    mockFile = { kind: 'unreadable' };
    await backUpIfDue(db, T0);
    expect(mockFile).toEqual({ kind: 'unreadable' });
  });

  it('writes nothing for a library with nothing saved', async () => {
    const fresh = await openTestDb();
    await reconcileLibrary(fresh, [video], T0);
    await backUpIfDue(fresh, T0);
    expect(mockFile).toEqual({ kind: 'none' });
  });

  it('tries again next time when writing failed', async () => {
    mockWriteFails = true;
    await expect(backUpIfDue(db, T0)).rejects.toThrow('no access');
    mockWriteFails = false;
    await backUpIfDue(db, T0 + 1);
    expect(savedAt()).toBe(T0 + 1);
  });

  it('takes over an older backup once it has been restored', async () => {
    await backUpNow(db, T0);
    const phone = await openTestDb();
    await reconcileLibrary(phone, [{ ...video, id: '9' }], T0 + 1);

    expect(await restoreFromFile(phone, T0 + 2)).toEqual({ videos: 1, playlists: 0, shows: 0 });
    expect((await getProgressMap(phone)).get('9')?.positionMs).toBe(50_000);
    expect(mockFile).toMatchObject({ backup: { installId: await getInstallId(phone) } });

    await backUpIfDue(phone, T0 + 2 + BACKUP_INTERVAL_MS);
    expect(savedAt()).toBe(T0 + 2 + BACKUP_INTERVAL_MS);
  });

  // Android backs app data up by itself, so a reinstall can bring back a copy of
  // this database from before the last few backups.
  describe('after an older copy of this library was put back', () => {
    beforeEach(async () => {
      await backUpNow(db, T0);
      const lost = await openTestDb();
      await reconcileLibrary(lost, [video], T0);
      await setSetting(lost, 'backup.installId', await getInstallId(db));
      await upsertProgress(lost, '1', { ...entry(T0 + 5), positionMs: 70_000 });
      await backUpNow(lost, T0 + 3 * BACKUP_INTERVAL_MS);
    });

    it('takes back what only the file knows before the daily backup replaces it', async () => {
      const now = T0 + 4 * BACKUP_INTERVAL_MS;
      expect(await backUpIfDue(db, now)).toBe(true);
      expect((await getProgressMap(db)).get('1')?.positionMs).toBe(70_000);
      expect(mockFile).toMatchObject({
        backup: { createdAt: now, videos: [{ progress: { positionMs: 70_000 } }] },
      });
      // Once is enough: from here on the library is the newer of the two.
      expect(await backUpIfDue(db, now + BACKUP_INTERVAL_MS)).toBe(false);
    });

    it('does the same for a backup made by hand', async () => {
      const { backup, caughtUp } = await backUpNow(db, T0 + 4 * BACKUP_INTERVAL_MS);
      expect(caughtUp).toBe(true);
      expect(backup.videos).toMatchObject([{ progress: { positionMs: 70_000 } }]);
    });
  });

  it('does not bring cleared history back after the app was killed during a backup', async () => {
    mockAfterWrite = () => jest.spyOn(db, 'runAsync').mockRejectedValue(new Error('killed'));
    await backUpIfDue(db, T0).catch(() => {});
    expect(savedAt()).toBe(T0);
    mockAfterWrite = () => {};
    jest.restoreAllMocks();

    await deleteProgressByIds(db, ['1']);
    await backUpIfDue(db, T0 + BACKUP_INTERVAL_MS);
    expect((await getProgressMap(db)).size).toBe(0);
  });

  it('keeps one install id', async () => {
    const id = await getInstallId(db);
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(await getInstallId(db)).toBe(id);
  });
});

describe('describeRestore', () => {
  it('says what came back in plain words', () => {
    expect(describeRestore({ videos: 0, playlists: 0, shows: 0 })).toBe('Everything in the backup is already here');
    expect(describeRestore({ videos: 1, playlists: 0, shows: 0 })).toBe('Restored 1 video');
    expect(describeRestore({ videos: 12, playlists: 1, shows: 3 })).toBe('Restored 12 videos, 1 playlist, 3 shows');
  });
});
