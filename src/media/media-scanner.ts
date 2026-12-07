import { AssetField, MediaType, Query } from 'expo-media-library';

import { pLimit } from '@/lib/p-limit';
import type { LibraryVideo } from '@/library/types';
import { deriveFolder } from './derive-folder';

const INFO_CONCURRENCY = 8;

/**
 * Enumerates all video assets on the device. Caller must ensure media
 * permission (granular 'video') is granted first. One `getInfo()` call per
 * asset fetches all metadata in a single native round-trip.
 */
export async function scanVideos(): Promise<LibraryVideo[]> {
  const assets = await new Query()
    .eq(AssetField.MEDIA_TYPE, MediaType.VIDEO)
    .orderBy(AssetField.CREATION_TIME)
    .exe();

  const limit = pLimit(INFO_CONCURRENCY);
  const results = await Promise.all(
    assets.map((asset) =>
      limit(async (): Promise<LibraryVideo | null> => {
        try {
          const info = await asset.getInfo();
          return {
            id: info.id,
            uri: info.uri,
            filename: info.filename,
            durationMs: info.duration ?? null,
            width: info.width ?? null,
            height: info.height ?? null,
            folder: deriveFolder(info.uri).path,
            thumbUri: null,
            createdAt: info.creationTime ?? null,
            modifiedAt: info.modificationTime ?? null,
          };
        } catch {
          // Asset disappeared or is unreadable since the query — skip it.
          return null;
        }
      }),
    ),
  );
  return results.filter((v): v is LibraryVideo => v !== null);
}
