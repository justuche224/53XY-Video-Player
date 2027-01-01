import { useEffect, useState } from 'react';

import { withFileBytes } from '@/lib/file-bytes';
import { type Chapter, readMkvChapters } from './mkv-chapters';

const NONE: Chapter[] = [];

/** The chapters stored inside the video at `uri`: [] until they are read, and when it has none. */
export function useChapters(uri: string): Chapter[] {
  const [read, setRead] = useState<{ uri: string; chapters: Chapter[] } | null>(null);

  useEffect(() => {
    const chapters = withFileBytes(uri, readMkvChapters);
    // Most files have none; those don't cost the player an extra render.
    if (chapters !== null && chapters.length > 0) setRead({ uri, chapters });
  }, [uri]);

  return read?.uri === uri ? read.chapters : NONE;
}
