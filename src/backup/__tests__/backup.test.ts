import { upsertProgress } from '@/db/progress-repo';
import { getProgressMap } from '@/db/progress-repo';
import { openTestDb, type TestDb } from '@/db/__tests__/real-db';
import { reconcileLibrary } from '@/db/reconcile-repo';
import type { LibraryVideo } from '@/library/types';
import { BACKUP_INTERVAL_MS, backUpIfDue, backUpNow, describeRestore, getInstallId, restoreFromFile } from '../backup';
import type { Backup } from '../format';
import type { BackupFile } from '../storage';

let mockFile: BackupFile = { kind: 'none' };
let mockWriteFails = false;
jest.mock('../storage', () => ({
  readBackupFile: () => mockFile,
  writeBackupFile: (backup: Backup) => {
    if (mockWriteFails) throw new Error('no access');
    mockFile = { kind: 'found', backup };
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
