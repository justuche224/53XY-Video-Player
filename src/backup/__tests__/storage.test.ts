import type { Backup } from '../format';
import { readBackupFile, writeBackupFile } from '../storage';

let mockApplicationId: string | null = null;
jest.mock('expo-application', () => ({
  get applicationId() {
    return mockApplicationId;
  },
}));

const mockFiles = new Map<string, string>();
jest.mock('expo-file-system', () => {
  const join = (parts: (string | { uri: string })[]) =>
    parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    textSync() {
      return mockFiles.get(this.uri);
    }
    write(text: string) {
      mockFiles.set(this.uri, text);
    }
    moveSync(to: File) {
      mockFiles.set(to.uri, mockFiles.get(this.uri)!);
      mockFiles.delete(this.uri);
    }
  }
  class Directory {
    uri: string;
    exists = true;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
    createFile(name: string) {
      const file = new File(this, name);
      file.write('');
      return file;
    }
  }
  return { File, Directory };
});

const backup = (installId: string): Backup => ({ installId, createdAt: 5, videos: [], playlists: [], shows: [] });
const names = () => [...mockFiles.keys()].map((uri) => uri.split('/').pop());

beforeEach(() => mockFiles.clear());

it.each([
  ['com.jvstuche.fiftythreexy', 'library-backup.json'],
  ['com.jvstuche.fiftythreexy.dev', 'library-backup-dev.json'],
  ['com.jvstuche.fiftythreexy.preview', 'library-backup-preview.json'],
  [null, 'library-backup.json'],
])('%s keeps its backup in %s', (applicationId, filename) => {
  mockApplicationId = applicationId;
  writeBackupFile(backup('me'));
  expect(names()).toEqual([filename]);
  expect(readBackupFile()).toEqual({ kind: 'found', backup: backup('me') });
});

it('keeps apps installed side by side out of each other’s backup', () => {
  mockApplicationId = 'com.jvstuche.fiftythreexy';
  writeBackupFile(backup('release'));
  mockApplicationId = 'com.jvstuche.fiftythreexy.dev';
  expect(readBackupFile()).toEqual({ kind: 'none' });
  writeBackupFile(backup('dev'));
  mockApplicationId = 'com.jvstuche.fiftythreexy';
  expect(readBackupFile()).toEqual({ kind: 'found', backup: backup('release') });
});
