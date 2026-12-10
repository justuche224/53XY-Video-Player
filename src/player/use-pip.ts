import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { getSetting, setSetting } from '@/db/settings-repo';

export function usePictureInPicture() {
  const db = useSQLiteContext();
  // Default false until SQLite resolves so disabling PiP never briefly arms
  // Android's auto-enter PiP on mount.
  const [pictureInPicture, setPictureInPictureState] = useState<boolean>(false);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      getSetting(db, 'picture_in_picture')
        .then((val) => {
          if (mounted) {
            setPictureInPictureState(val === null ? true : val === 'true');
          }
        })
        .catch(() => {});
      return () => {
        mounted = false;
      };
    }, [db]),
  );

  const setPictureInPicture = async (v: boolean) => {
    setPictureInPictureState(v);
    await setSetting(db, 'picture_in_picture', v ? 'true' : 'false');
  };

  return { pictureInPicture, setPictureInPicture };
}
