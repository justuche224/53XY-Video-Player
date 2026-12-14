import { act, renderHook } from '@testing-library/react-native';
import { useSQLiteContext } from 'expo-sqlite';

import {
  EMPTY_SHOW_PREFS,
  clearShowPrefs,
  getShowPrefs,
  incrementCreditsNudges,
  patchShowPrefs,
  type ShowPrefs,
} from '@/db/show-prefs-repo';
import { useShowPrefs } from '@/player/use-show-prefs';

jest.mock('expo-sqlite', () => ({ useSQLiteContext: jest.fn() }));
jest.mock('@/db/show-prefs-repo', () => ({
  ...jest.requireActual('@/db/show-prefs-repo'),
  getShowPrefs: jest.fn(),
  patchShowPrefs: jest.fn(),
  clearShowPrefs: jest.fn(),
  incrementCreditsNudges: jest.fn(),
}));

const db = {} as ReturnType<typeof useSQLiteContext>;
type Props = { showKey: string | null };

function pendingPrefs() {
  let resolve!: (prefs: ShowPrefs) => void;
  const promise = new Promise<ShowPrefs>((done) => { resolve = done; });
  return { promise, resolve };
}

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(useSQLiteContext).mockReturnValue(db);
  jest.mocked(patchShowPrefs).mockResolvedValue(undefined);
});

it('uses empty preferences and skips repository operations without a show', async () => {
  const { result } = await renderHook(() => useShowPrefs(null));

  await act(() => {
    result.current.patch({ rate: 2 });
    result.current.clearAll();
    result.current.bumpNudge();
  });

  expect(result.current.prefs).toEqual(EMPTY_SHOW_PREFS);
  expect(result.current.loadedKey).toBeNull();
  expect(getShowPrefs).not.toHaveBeenCalled();
  expect(patchShowPrefs).not.toHaveBeenCalled();
  expect(clearShowPrefs).not.toHaveBeenCalled();
  expect(incrementCreditsNudges).not.toHaveBeenCalled();
});

it('loads and optimistically patches the active show, then waits for the next show', async () => {
  const a = { ...EMPTY_SHOW_PREFS, rate: 1.5 };
  const b = pendingPrefs();
  jest.mocked(getShowPrefs).mockResolvedValueOnce(a).mockReturnValueOnce(b.promise);
  const { result, rerender } = await renderHook(
    ({ showKey }: Props) => useShowPrefs(showKey),
    { initialProps: { showKey: 'a' } },
  );

  expect(getShowPrefs).toHaveBeenCalledWith(db, 'a');
  expect(result.current.prefs).toEqual(a);
  expect(result.current.loadedKey).toBe('a');

  await act(() => { result.current.patch({ rate: 2 }); });
  expect(result.current.prefs.rate).toBe(2);
  expect(patchShowPrefs).toHaveBeenCalledTimes(1);
  expect(patchShowPrefs).toHaveBeenCalledWith(db, 'a', { rate: 2 }, expect.any(Number));

  await rerender({ showKey: 'b' });
  expect(result.current.prefs).toEqual(EMPTY_SHOW_PREFS);
  expect(result.current.loadedKey).toBeNull();
  await act(() => { b.resolve({ ...EMPTY_SHOW_PREFS, rate: 1.25 }); });
  expect(getShowPrefs).toHaveBeenLastCalledWith(db, 'b');
  expect(result.current.prefs.rate).toBe(1.25);
  expect(result.current.loadedKey).toBe('b');
});

it('discards a late read for the previous show', async () => {
  const a = pendingPrefs();
  const b = pendingPrefs();
  jest.mocked(getShowPrefs).mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
  const { result, rerender } = await renderHook(
    ({ showKey }: Props) => useShowPrefs(showKey),
    { initialProps: { showKey: 'a' } },
  );

  await rerender({ showKey: 'b' });
  expect(result.current.loadedKey).toBeNull();
  await act(() => { b.resolve({ ...EMPTY_SHOW_PREFS, rate: 1.25 }); });
  await act(() => { a.resolve({ ...EMPTY_SHOW_PREFS, rate: 2 }); });
  expect(result.current.prefs.rate).toBe(1.25);
  expect(result.current.loadedKey).toBe('b');
});

it('keeps a choice made while loading and preserves the rest of the stored row', async () => {
  const pending = pendingPrefs();
  jest.mocked(getShowPrefs).mockReturnValueOnce(pending.promise);
  const { result } = await renderHook(() => useShowPrefs('a'));

  await act(() => { result.current.patch({ displayMode: 'crop' }); });
  expect(result.current.prefs).toEqual(EMPTY_SHOW_PREFS);
  expect(result.current.loadedKey).toBeNull();

  await act(() => { pending.resolve({ ...EMPTY_SHOW_PREFS, displayMode: 'fit', rate: 1.5 }); });
  expect(result.current.prefs).toEqual({ ...EMPTY_SHOW_PREFS, displayMode: 'crop', rate: 1.5 });
  expect(result.current.loadedKey).toBe('a');
});
