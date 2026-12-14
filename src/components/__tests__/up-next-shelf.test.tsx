import { fireEvent, render, screen } from '@testing-library/react-native';

import type { LibraryVideo } from '@/library/types';
import type { UpNextItem } from '@/library/up-next';
import { UpNextShelf } from '../up-next-shelf';

jest.mock('../video-thumbnail', () => ({ VideoThumbnail: () => null }));
jest.mock('../pressable-scale', () => ({
  PressableScale: require('react-native').Pressable,
}));
jest.mock('@/theme/theme-provider', () => ({
  useTheme: () => ({
    colors: { onSurface: '#fff', surfaceVariant: '#333', primary: '#abc', onPrimary: '#222' },
    spacing: require('@/theme/resolve-theme').SPACING,
    radius: require('@/theme/resolve-theme').RADIUS,
  }),
}));

const video: LibraryVideo = {
  id: 'episode-5',
  uri: 'file:///episode-5.mp4',
  filename: 'Example.Show.S02E05.mp4',
  durationMs: 24 * 60 * 1000,
  width: null,
  height: null,
  folder: '',
  thumbUri: null,
  createdAt: null,
  modifiedAt: null,
};
const nextVideo = { ...video, id: 'episode-6', filename: 'Example.Show.S02E06.mp4' };
const continuing: UpNextItem = {
  group: {
    key: 'example-show',
    title: 'Example Show',
    kind: 'name',
    items: [video, nextVideo],
    count: 2,
  },
  video,
  kind: 'continue',
  percent: 0.25,
  isNew: false,
  lastPlayedAt: 1000,
};

it('renders nothing when the shelf is empty', async () => {
  const view = await render(<UpNextShelf items={[]} onPlay={jest.fn()} />);
  expect(view.toJSON()).toBeNull();
});

it('shows the shelf heading, show title, episode and remaining time', async () => {
  await render(<UpNextShelf items={[continuing]} onPlay={jest.fn()} />);
  expect(screen.getByRole('header', { name: 'Up next' })).toBeOnTheScreen();
  expect(screen.getByText('Example Show')).toBeOnTheScreen();
  expect(screen.getByText('S02E05 · 18:00 left')).toBeOnTheScreen();
  expect(screen.queryByText('NEW')).toBeNull();
});

it('marks a new next episode and shows its duration', async () => {
  const next: UpNextItem = { ...continuing, video: nextVideo, kind: 'next', percent: 0, isNew: true };
  await render(<UpNextShelf items={[next]} onPlay={jest.fn()} />);
  expect(screen.getByText('NEW')).toBeOnTheScreen();
  expect(screen.getByText('S02E06 · 24:00')).toBeOnTheScreen();
});

it('plays the item when its card is pressed', async () => {
  const onPlay = jest.fn();
  await render(<UpNextShelf items={[continuing]} onPlay={onPlay} />);
  await fireEvent.press(screen.getByRole('button', { name: /Example Show/ }));
  expect(onPlay).toHaveBeenCalledTimes(1);
  expect(onPlay).toHaveBeenCalledWith(continuing);
});
