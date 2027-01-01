import type { ProgressEntry } from '@/db/progress-repo';
import type { LibraryVideo } from '../types';
import { watchedFiles } from '../free-space';

const video = (id: string): LibraryVideo => ({
  id, uri: `file:///${id}.mkv`, filename: `${id}.mkv`, durationMs: 100_000, width: null, height: null,
  folder: '/', thumbUri: null, createdAt: null, modifiedAt: null,
});
const entry = (percent: number, completed: boolean): ProgressEntry => ({
  percent, completed, positionMs: percent * 100_000, lastPlayedAt: 1,
});
const SIZES: Record<string, number> = { small: 10, big: 30, middle: 20 };
const sizeOf = (uri: string) => SIZES[uri.slice('file:///'.length, -'.mkv'.length)] ?? 0;

describe('watchedFiles', () => {
  it('lists finished videos, biggest first', () => {
    const progress = new Map([
      ['small', entry(1, true)], ['big', entry(0.97, true)], ['middle', entry(0.01, true)],
    ]);
    const files = watchedFiles([video('small'), video('big'), video('middle')], progress, sizeOf);
    expect(files.map((f) => [f.video.id, f.bytes])).toEqual([['big', 30], ['middle', 20], ['small', 10]]);
  });

  it('leaves out videos that are unwatched, unfinished or being watched again', () => {
    const progress = new Map([['half', entry(0.5, false)], ['again', entry(0.5, true)]]);
    expect(watchedFiles([video('new'), video('half'), video('again')], progress, sizeOf)).toEqual([]);
  });

  it('keeps a file whose size cannot be read, at the end', () => {
    const progress = new Map([['unknown', entry(1, true)], ['small', entry(1, true)]]);
    const files = watchedFiles([video('unknown'), video('small')], progress, sizeOf);
    expect(files.map((f) => f.video.id)).toEqual(['small', 'unknown']);
  });
});
