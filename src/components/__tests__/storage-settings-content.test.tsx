import { act, render, screen } from '@testing-library/react-native';

import type { BackupFile } from '@/backup/storage';
import { StorageSettingsContent } from '../settings/storage-settings-content';

let mockFile: BackupFile = { kind: 'none' };
jest.mock('@/backup/storage', () => ({ readBackupFile: () => mockFile, writeBackupFile: jest.fn() }));
jest.mock('@/backup/backup', () => ({
  ...jest.requireActual('@/backup/backup'),
  getInstallId: async () => 'this-install',
}));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => ({}) }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('@/library/library-provider', () => ({ useLibraryData: () => ({ reload: jest.fn() }) }));
jest.mock('@/permissions/media-access-provider', () => ({ useMediaAccess: () => ({ allFilesAccess: true }) }));
jest.mock('@/subtitles/storage-access', () => ({ openAllFilesAccessSettings: jest.fn() }));
jest.mock('@/components/app-icon', () => ({ AppIcon: () => null }));
jest.mock('@/components/pressable-scale', () => ({ PressableScale: require('react-native').Pressable }));
jest.mock('@/theme/theme-provider', () => ({
  useTheme: () => ({
    colors: { onSurface: '#fff', onSurfaceVariant: '#aaa', surface: '#000', outlineVariant: '#333' },
    spacing: require('@/theme/resolve-theme').SPACING,
    radius: require('@/theme/resolve-theme').RADIUS,
    icon: { sm: 18, md: 24 },
    elevation: () => ({}),
  }),
}));

const found = (installId: string): BackupFile => ({
  kind: 'found',
  backup: { installId, createdAt: Date.now(), videos: [], playlists: [], shows: [] },
});

async function open(file: BackupFile) {
  mockFile = file;
  await render(<StorageSettingsContent />);
  await act(async () => {});
}

it.each([
  ['there is no backup yet', { kind: 'none' } as const],
  ['the backup is its own', found('this-install')],
])('says it backs up every day when %s', async (_when, file) => {
  await open(file);
  expect(screen.getByText(/Also runs once a day/)).toBeOnTheScreen();
  expect(screen.queryByText(/paused/)).toBeNull();
});

it.each([
  ['comes from another install', found('old-phone')],
  ['cannot be read', { kind: 'unreadable' } as const],
])('says daily backups are paused when the backup %s', async (_what, file) => {
  await open(file);
  expect(screen.getByText(/Daily backups are paused until you restore or replace the one above/)).toBeOnTheScreen();
  expect(screen.queryByText(/Also runs once a day/)).toBeNull();
});
