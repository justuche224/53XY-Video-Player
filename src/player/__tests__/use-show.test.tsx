import { renderHook } from '@testing-library/react-native';

import { groupByName } from '@/library/group-videos';
import type { LibraryVideo } from '@/library/types';
import { useShow } from '../use-show';

let mockGroups: ReturnType<typeof groupByName> = [];
let mockGroupsWithGone: ReturnType<typeof groupByName> = [];
jest.mock('@/library/library-provider', () => ({
  useLibraryData: () => ({ groupsByName: mockGroups, groupsWithGone: mockGroupsWithGone }),
}));

const episode = (n: number): LibraryVideo => ({
  id: String(n), uri: `file:///Show/Show S01E0${n}.mkv`, filename: `Show S01E0${n}.mkv`, folder: '/Show',
  durationMs: 1, width: 1, height: 1, thumbUri: null, createdAt: 1, modifiedAt: 1,
});
const film: LibraryVideo = { ...episode(9), id: 'film', filename: 'Film.mkv' };

it('keeps the last episode left on the phone in its show', async () => {
  mockGroups = groupByName([episode(3), film], new Map());
  mockGroupsWithGone = groupByName([episode(3), film, episode(1), episode(2)], new Map());
  const { result, rerender } = await renderHook(({ id }: { id: string | null }) => useShow(id), {
    initialProps: { id: '3' as string | null },
  });
  expect(result.current).toEqual({ showKey: mockGroupsWithGone.find((g) => g.title === 'Show')!.key, showTitle: 'Show' });

  await rerender({ id: 'film' });
  expect(result.current).toEqual({ showKey: null, showTitle: null });
  await rerender({ id: null });
  expect(result.current).toEqual({ showKey: null, showTitle: null });
});
