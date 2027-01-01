import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { Alert, Platform, ScrollView, ToastAndroid } from 'react-native';

import { backUpNow, describeRestore, getInstallId, restoreFromFile } from '@/backup/backup';
import { readBackupFile, type BackupFile } from '@/backup/storage';
import { ListItem } from '@/components/list-item';
import { SettingsGroup } from '@/components/settings-group';
import { dayBucket } from '@/history/bucket-day';
import { useLibraryData } from '@/library/library-provider';
import { useMediaAccess } from '@/permissions/media-access-provider';
import { openAllFilesAccessSettings } from '@/subtitles/storage-access';
import { useTheme } from '@/theme/theme-provider';

function toast(message: string) {
  if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
}

const videoCount = (n: number) => `${n} ${n === 1 ? 'video' : 'videos'}`;

function savedWhen(createdAt: number): string {
  const day = dayBucket(createdAt, Date.now()).label;
  const time = new Date(createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return `${day}, ${time}`;
}

export function StorageSettingsContent() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { spacing } = useTheme();
  const { allFilesAccess } = useMediaAccess();
  const { reload } = useLibraryData();
  const [file, setFile] = useState<BackupFile>({ kind: 'none' });
  const [installId, setInstallId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!allFilesAccess) return;
      getInstallId(db)
        .then((id) => {
          setInstallId(id);
          setFile(readBackupFile());
        })
        .catch((error) => console.warn('[backup] could not read the install id:', error));
    }, [db, allFilesAccess]),
  );

  const fromHere = file.kind === 'found' && file.backup.installId === installId;
  // The daily backup never replaces a file this install did not write (see backUpIfDue).
  const paused = file.kind !== 'none' && !fromHere;

  const busyRef = useRef(false);
  const run = async (work: () => Promise<string>, failure: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      toast(await work());
    } catch (error) {
      console.warn('[backup]', failure, error);
      Alert.alert(failure, 'Check that 53XY still has All files access, then try again.');
    } finally {
      busyRef.current = false;
      setFile(readBackupFile());
    }
  };

  const backUp = () =>
    run(async () => {
      const { backup, caughtUp } = await backUpNow(db, Date.now());
      if (caughtUp) reload();
      return `Backed up ${videoCount(backup.videos.length)}`;
    }, 'Could not back up');

  const onBackUp = () => {
    // Anything this install did not write may be the only copy of something.
    if (!paused) {
      void backUp();
      return;
    }
    Alert.alert(
      'Replace the backup?',
      file.kind === 'found'
        ? `The saved backup is from another install (${savedWhen(file.backup.createdAt)}, ${videoCount(file.backup.videos.length)}). Restore it first to keep what is in it.`
        : 'There is already a backup file, but it cannot be read.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Replace', style: 'destructive', onPress: () => void backUp() },
      ],
    );
  };

  const onRestore = () =>
    void run(async () => {
      const result = await restoreFromFile(db, Date.now());
      reload();
      return describeRestore(result);
    }, 'Could not restore');

  return (
    <ScrollView
      contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xl * 2 }}
      bounces
      overScrollMode="always">
      <SettingsGroup insetDividers={false}>
        {allFilesAccess ? (
          <ListItem
            icon="backup"
            title="Library backup"
            subtitle={
              file.kind === 'none'
                ? 'Not backed up yet'
                : file.kind === 'unreadable'
                  ? 'The backup file cannot be read'
                  : `${fromHere ? '' : 'From another install · '}${savedWhen(file.backup.createdAt)} · ${videoCount(file.backup.videos.length)}`
            }
          />
        ) : (
          <ListItem
            icon="backup"
            title="Library backup"
            subtitle="Needs All files access. Tap to allow it."
            onPress={() => void openAllFilesAccessSettings()}
          />
        )}
        <ListItem
          title="Back up now"
          subtitle={`Watch history, playlists, groups and show settings. ${
            paused
              ? 'Daily backups are paused until you restore or replace the one above.'
              : 'Also runs once a day.'
          }`}
          onPress={allFilesAccess ? onBackUp : undefined}
        />
        <ListItem
          title="Restore from backup"
          subtitle={
            file.kind === 'found'
              ? 'Adds what is missing. Nothing on this phone is removed.'
              : 'Nothing to restore'
          }
          onPress={allFilesAccess && file.kind === 'found' ? onRestore : undefined}
        />
      </SettingsGroup>

      <SettingsGroup insetDividers={false}>
        <ListItem
          icon="delete_sweep"
          title="Free up space"
          subtitle="Delete videos you have watched"
          onPress={() => router.push('/free-space')}
        />
      </SettingsGroup>
    </ScrollView>
  );
}
