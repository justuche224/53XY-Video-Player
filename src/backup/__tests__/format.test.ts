import { EMPTY_SHOW_PREFS } from '@/db/show-prefs-repo';
import { parseBackup, toBackupJson, type Backup } from '../format';

const backup: Backup = {
  installId: 'phone-1',
  createdAt: 1_000,
  videos: [
    {
      filename: 'a.mkv', durationMs: 100, folder: '/a', group: 'Mine',
      progress: {
        positionMs: 10, percent: 0.1, completed: false, lastPlayedAt: 5, displayMode: 'crop',
        subtitleUri: 'file:///a.srt', subtitleDelayMs: 250, embeddedSubtitleId: '2', subtitleUserSet: true,
      },
    },
    { filename: 'b.mkv', durationMs: null, folder: '/b', group: null, progress: null },
  ],
  playlists: [{ id: 'p1', name: 'Later', createdAt: 1, updatedAt: 2, items: [1, 0] }],
  shows: [{ key: 'show', prefs: { ...EMPTY_SHOW_PREFS, introSec: 85, introStartSec: 30, subtitle: 'off' } }],
};

describe('backup file', () => {
  it('reads back exactly what it wrote', () => {
    expect(parseBackup(toBackupJson(backup))).toEqual(backup);
  });

  it('refuses a file that is not a backup', () => {
    for (const text of ['', 'not json', '[]', 'null', '{}', '{"videos":[]}', '{"app":"other","videos":[]}']) {
      expect(parseBackup(text)).toBeNull();
    }
  });

  it('drops a damaged entry without shifting the playlists that point past it', () => {
    const raw = JSON.parse(toBackupJson(backup));
    raw.videos.unshift({ durationMs: 5 });
    raw.playlists[0].items = [2, 0, 1, 99, 'x'];
    raw.shows.push({ key: 7 });
    const parsed = parseBackup(JSON.stringify(raw))!;
    expect(parsed.videos.map((v) => v.filename)).toEqual(['a.mkv', 'b.mkv']);
    expect(parsed.playlists[0].items).toEqual([1, 0]);
    expect(parsed.shows).toHaveLength(1);
  });

  it('fills in fields an older or newer version left out', () => {
    const parsed = parseBackup(JSON.stringify({
      app: '53XY', version: 9, createdAt: 3, something: 'new',
      videos: [{ filename: 'a.mkv', progress: { positionMs: 4, lastPlayedAt: 9 } }],
      shows: [{ key: 'show', prefs: { creditsSec: 60 } }],
    }))!;
    expect(parsed).toEqual({
      installId: '', createdAt: 3, playlists: [],
      videos: [{
        filename: 'a.mkv', durationMs: null, folder: '', group: null,
        progress: {
          positionMs: 4, percent: 0, completed: false, lastPlayedAt: 9, displayMode: null,
          subtitleUri: null, subtitleDelayMs: 0, embeddedSubtitleId: null, subtitleUserSet: false,
        },
      }],
      shows: [{ key: 'show', prefs: { ...EMPTY_SHOW_PREFS, creditsSec: 60 } }],
    });
  });
});
