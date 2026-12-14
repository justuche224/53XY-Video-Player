import { render, screen } from '@testing-library/react-native';

import type { Group, LibraryVideo } from '@/library/types';
import { EpisodeRow } from '../episode-row';
import { GroupCard } from '../group-card';
import { GroupRow } from '../group-row';

jest.mock('../thumbnail-collage', () => ({ ThumbnailCollage: () => null }));
jest.mock('../video-thumbnail', () => ({ VideoThumbnail: () => null }));
jest.mock('../pressable-scale', () => ({
  PressableScale: require('react-native').Pressable,
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@/theme/theme-provider', () => ({
  useTheme: () => ({
    colors: {
      onSurface: '#fff',
      primary: '#abc',
      primaryContainer: '#def',
      onPrimaryContainer: '#222',
    },
    spacing: require('@/theme/resolve-theme').SPACING,
    radius: require('@/theme/resolve-theme').RADIUS,
    icon: { md: 24 },
    elevation: () => '#333',
    shadow: () => undefined,
  }),
}));

const video: LibraryVideo = {
  id: 'episode-1',
  uri: 'file:///episode-1.mp4',
  filename: 'Example.Show.S01E01.mp4',
  durationMs: null,
  width: null,
  height: null,
  folder: '',
  thumbUri: null,
  createdAt: null,
  modifiedAt: null,
};
const group: Group = {
  key: 'example-show',
  title: 'Example Show',
  kind: 'name',
  items: [video, { ...video, id: 'episode-2', filename: 'Example.Show.S01E02.mp4' }],
  count: 2,
};

describe.each([
  { name: 'GroupCard', Component: GroupCard },
  { name: 'GroupRow', Component: GroupRow },
])('$name', ({ Component }) => {
  it('shows the new episode count', async () => {
    await render(<Component group={group} percent={0} newCount={2} />);
    expect(screen.getByText('2 new')).toBeOnTheScreen();
  });

  it.each([0, undefined])('omits the count chip for newCount=%s', async (newCount) => {
    await render(<Component group={group} percent={0} newCount={newCount} />);
    expect(screen.getByText(group.title)).toBeOnTheScreen();
    expect(screen.queryByText(/^\d+ new$/)).toBeNull();
  });
});

it('omits the count chip on a watched group card', async () => {
  await render(<GroupCard group={group} percent={0} newCount={2} watched />);
  expect(screen.getByText(group.title)).toBeOnTheScreen();
  expect(screen.queryByText('2 new')).toBeNull();
});

it('shows NEW for a new episode', async () => {
  await render(<EpisodeRow video={video} percent={0} isNew />);
  expect(screen.getByText('NEW')).toBeOnTheScreen();
});

it('omits NEW when isNew is absent', async () => {
  await render(<EpisodeRow video={video} percent={0} />);
  expect(screen.getByText(video.filename)).toBeOnTheScreen();
  expect(screen.queryByText('NEW')).toBeNull();
});
