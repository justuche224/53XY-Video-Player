import { fireEvent, render, screen } from '@testing-library/react-native';

import { EMPTY_SHOW_PREFS } from '@/db/show-prefs-repo';
import { ShowSheet } from '../show-sheet';

jest.mock('react-native-worklets', () => ({ scheduleOnRN: jest.fn() }));
jest.mock('../player-pressable-scale', () => ({
  PlayerPressableScale: require('react-native').Pressable,
}));
jest.mock('@/components/pressable-scale', () => ({
  PressableScale: require('react-native').Pressable,
}));

jest.mock('@/theme/theme-provider', () => ({
  useTheme: () => ({
    colors: { onSurface: '#fff', primary: '#abc', surface: '#222' },
    spacing: { sm: 8, md: 12, lg: 16, xl: 24 },
    radius: { xl: 24, pill: 100 },
  }),
}));

const props = {
  showTitle: 'Example Show',
  prefs: EMPTY_SHOW_PREFS,
  globalIntroSec: 85,
  labels: { audio: 'English', subtitle: 'French', displayMode: 'Fit' },
  onPatch: jest.fn(),
  onReset: jest.fn(),
  onClose: jest.fn(),
};

beforeEach(() => jest.clearAllMocks());

it('shows the title and intro choices and saves Off and Default', async () => {
  await render(<ShowSheet {...props} />);
  expect(screen.getByText('Example Show')).toBeOnTheScreen();
  for (const label of ['Default (85s)', 'Off', '60', '85', '90', '120']) {
    expect(screen.getByRole('button', { name: label })).toBeOnTheScreen();
  }
  await fireEvent.press(screen.getByRole('button', { name: 'Off' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Default (85s)' }));
  expect(props.onPatch.mock.calls).toEqual([[{ introSec: 0 }], [{ introSec: null }]]);
});

it('captures credits in the last quarter', async () => {
  await render(<ShowSheet {...props} capture={{ positionSec: 1200, durationSec: 1290 }} />);
  const capture = screen.getByRole('button', { name: 'Credits start here' });
  expect(capture).toBeEnabled();
  await fireEvent.press(capture);
  expect(props.onPatch).toHaveBeenCalledWith({ creditsSec: 90 });
});

it('disables capture earlier in playback and hides it outside the player', async () => {
  const view = await render(
    <ShowSheet {...props} capture={{ positionSec: 600, durationSec: 1290 }} />,
  );
  const capture = screen.getByRole('button', { name: 'Credits start here' });
  expect(capture).toBeDisabled();
  await fireEvent.press(capture);
  expect(props.onPatch).not.toHaveBeenCalled();
  await view.rerender(<ShowSheet {...props} />);
  expect(screen.queryByText('Credits start here')).toBeNull();
});

it('shows and clears a saved credits mark', async () => {
  await render(<ShowSheet {...props} prefs={{ ...EMPTY_SHOW_PREFS, creditsSec: 92 }} />);
  expect(screen.getByText('Next episode starts 1:32 before the end')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Clear'));
  expect(props.onPatch).toHaveBeenCalledWith({ creditsSec: null });
});

it('shows only remembered rows and clears each field independently', async () => {
  const track = { language: 'en', name: null, index: 0 };
  const rows = [
    ['rate', 'Speed', '1.5×', 1.5],
    ['audio', 'Audio', 'English', track],
    ['subtitle', 'Subtitles', 'French', track],
    ['displayMode', 'Picture', 'Fit', 'fit'],
  ] as const;

  const view = await render(<ShowSheet {...props} />);
  for (const [field, label, value, pref] of rows) {
    await view.rerender(<ShowSheet {...props} prefs={{ ...EMPTY_SHOW_PREFS, [field]: pref }} />);
    expect(screen.getByText(label)).toBeOnTheScreen();
    expect(screen.getByText(value)).toBeOnTheScreen();
    expect(screen.getAllByText('Clear')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: `Clear ${label.toLowerCase()}` }));
    expect(props.onPatch).toHaveBeenLastCalledWith({ [field]: null });
  }
  await view.rerender(<ShowSheet {...props} />);
  expect(screen.queryByText('Clear')).toBeNull();
});

it('resets all show preferences', async () => {
  await render(<ShowSheet {...props} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Reset all' }));
  expect(props.onReset).toHaveBeenCalledTimes(1);
});
