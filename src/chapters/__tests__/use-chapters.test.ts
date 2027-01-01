import { renderHook } from '@testing-library/react-native';

import { withFileBytes } from '@/lib/file-bytes';
import type { Chapter } from '../mkv-chapters';
import { useChapters } from '../use-chapters';

jest.mock('@/lib/file-bytes', () => ({ withFileBytes: jest.fn() }));

const chapter = (name: string): Chapter => ({ startSec: 0, endSec: null, name });
const FILES: Record<string, Chapter[]> = { 'file:///a.mkv': [chapter('A')], 'file:///b.mkv': [chapter('B')], 'file:///c.mp4': [] };

beforeEach(() => {
  jest.mocked(withFileBytes).mockReset().mockImplementation((uri) => FILES[uri] ?? null);
});

it("gives each video its own chapters, never the previous one's", async () => {
  const seen: [string, string[]][] = [];
  const { rerender } = await renderHook(({ uri }: { uri: string }) => {
    seen.push([uri, useChapters(uri).map(({ name }) => name)]);
  }, { initialProps: { uri: 'file:///a.mkv' } });
  expect(seen.at(-1)).toEqual(['file:///a.mkv', ['A']]);

  await rerender({ uri: 'file:///b.mkv' });
  expect(seen.at(-1)).toEqual(['file:///b.mkv', ['B']]);

  await rerender({ uri: 'file:///c.mp4' });
  expect(seen.at(-1)).toEqual(['file:///c.mp4', []]);

  await rerender({ uri: 'content://gone' });
  expect(seen.at(-1)).toEqual(['content://gone', []]);

  for (const [uri, names] of seen) {
    expect([[], (FILES[uri] ?? []).map(({ name }) => name)]).toContainEqual(names);
  }
});

it('reads a file once, however often the player renders', async () => {
  const { rerender } = await renderHook(() => useChapters('file:///a.mkv'), { initialProps: undefined });
  await rerender(undefined);
  await rerender(undefined);
  expect(withFileBytes).toHaveBeenCalledTimes(1);
});
