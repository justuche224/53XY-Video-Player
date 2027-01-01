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
    colors: { onSurface: '#fff', onSurfaceVariant: '#aaa', outline: '#555', primary: '#abc', onPrimary: '#000', surface: '#222' },
    spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 },
    radius: { md: 12, xl: 24, pill: 100 },
    icon: { sm: 18 },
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
  for (const label of ['Default (85s)', 'Off', '60', '85', '90', '120', 'Custom…']) {
    expect(screen.getByRole('button', { name: label })).toBeOnTheScreen();
  }
  await fireEvent.press(screen.getByRole('button', { name: 'Off' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Default (85s)' }));
  expect(props.onPatch.mock.calls).toEqual([[{ introSec: 0 }], [{ introSec: null }]]);
});

it("says when the episode's own chapters are used", async () => {
  const fileMarks = { intro: { startSec: 62, endSec: 92 }, creditsStartSec: 2530, sceneAfterCredits: false };
  const view = await render(<ShowSheet {...props} fileMarks={fileMarks} />);
  expect(screen.getByText(/own times: intro 1:02 – 1:32, credits from 42:10/)).toBeOnTheScreen();

  await view.rerender(<ShowSheet {...props} fileMarks={fileMarks} prefs={{ ...EMPTY_SHOW_PREFS, introSec: 0 }} />);
  expect(screen.getByText(/own times: credits from 42:10/)).toBeOnTheScreen();

  await view.rerender(<ShowSheet {...props} />);
  expect(screen.queryByText(/own times/)).toBeNull();
});

it("says when a scene after the credits keeps the show's mark from being used", async () => {
  const fileMarks = { intro: null, creditsStartSec: null, sceneAfterCredits: true };
  const view = await render(<ShowSheet {...props} fileMarks={fileMarks} />);
  expect(screen.queryByText(/more after this episode's credits/)).toBeNull();

  await view.rerender(<ShowSheet {...props} fileMarks={fileMarks} prefs={{ ...EMPTY_SHOW_PREFS, creditsSec: 120 }} />);
  expect(screen.getByText(/more after this episode's credits/)).toBeOnTheScreen();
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

async function enterTime(label: string, minutes: string, seconds: string) {
  await fireEvent.changeText(screen.getByLabelText(`${label} minutes`), minutes);
  await fireEvent.changeText(screen.getByLabelText(`${label} seconds`), seconds);
}

it('sets a custom show length, and the dialog replaces the sheet until closed', async () => {
  await render(<ShowSheet {...props} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Custom…' }));
  expect(screen.getByLabelText('Intro length minutes')).toBeOnTheScreen();
  expect(screen.queryByText('Example Show')).toBeNull();
  await fireEvent.press(screen.getByText('Cancel'));
  expect(screen.getByText('Example Show')).toBeOnTheScreen();
  expect(props.onPatch).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('button', { name: 'Custom…' }));
  await enterTime('Intro length', '1', '47');
  await fireEvent.press(screen.getByText('Set'));
  expect(props.onPatch).toHaveBeenCalledWith({ introSec: 107 });
  expect(screen.getByText('Example Show')).toBeOnTheScreen();
});

it('shows a custom show length on its chip', async () => {
  await render(<ShowSheet {...props} prefs={{ ...EMPTY_SHOW_PREFS, introSec: 107 }} />);
  const chip = screen.getByRole('button', { name: '1:47' });
  expect(chip).toBeSelected();
  await fireEvent.press(chip);
  expect(screen.getByLabelText('Intro length minutes')).toHaveDisplayValue('1');
  expect(screen.getByLabelText('Intro length seconds')).toHaveDisplayValue('47');
});

it('marks the intro start in the first half only', async () => {
  const view = await render(<ShowSheet {...props} capture={{ positionSec: 130.4, durationSec: 1300 }} />);
  const start = screen.getByRole('button', { name: 'Intro starts here' });
  expect(start).toBeEnabled();
  await fireEvent.press(start);
  expect(props.onPatch).toHaveBeenCalledWith({ introStartSec: 130 });

  await view.rerender(<ShowSheet {...props} capture={{ positionSec: 700, durationSec: 1300 }} />);
  expect(screen.getByRole('button', { name: 'Intro starts here' })).toBeDisabled();

  await view.rerender(<ShowSheet {...props} />);
  expect(screen.queryByText('Intro starts here')).toBeNull();
});

it('marks the intro end from the start mark', async () => {
  const marked = { ...EMPTY_SHOW_PREFS, introStartSec: 130 };
  const view = await render(
    <ShowSheet {...props} prefs={marked} capture={{ positionSec: 215.4, durationSec: 1300 }} />,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Intro ends here' }));
  expect(props.onPatch).toHaveBeenCalledWith({ introSec: 85 });

  await view.rerender(<ShowSheet {...props} prefs={marked} capture={{ positionSec: 130, durationSec: 1300 }} />);
  expect(screen.getByRole('button', { name: 'Intro ends here' })).toBeDisabled();

  await view.rerender(<ShowSheet {...props} capture={{ positionSec: 215.4, durationSec: 1300 }} />);
  expect(screen.getByRole('button', { name: 'Intro ends here' })).toBeDisabled();
});

it('shows, edits and clears the mark', async () => {
  await render(<ShowSheet {...props} prefs={{ ...EMPTY_SHOW_PREFS, introStartSec: 130 }} />);
  expect(screen.getByText('Intro 2:10 – 3:35')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Edit intro times' }));
  expect(screen.getByLabelText('Starts at minutes')).toHaveDisplayValue('2');
  expect(screen.getByLabelText('Starts at seconds')).toHaveDisplayValue('10');
  expect(screen.getByLabelText('Ends at minutes')).toHaveDisplayValue('3');
  expect(screen.getByLabelText('Ends at seconds')).toHaveDisplayValue('35');
  await fireEvent.changeText(screen.getByLabelText('Ends at minutes'), '4');
  await fireEvent.press(screen.getByText('Set'));
  expect(props.onPatch).toHaveBeenLastCalledWith({ introStartSec: 130, introSec: 145 });

  await fireEvent.press(screen.getByRole('button', { name: 'Clear intro mark' }));
  expect(props.onPatch).toHaveBeenLastCalledWith({ introStartSec: null });
});

it('labels a mark whose skip is off', async () => {
  await render(<ShowSheet {...props} prefs={{ ...EMPTY_SHOW_PREFS, introStartSec: 130, introSec: 0 }} />);
  expect(screen.getByText('Intro at 2:10 · skip off')).toBeOnTheScreen();
});

it('sets intro times without a video (group screen)', async () => {
  await render(<ShowSheet {...props} />);
  expect(screen.queryByText('Intro starts here')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Set intro times' }));
  expect(screen.getByLabelText('Starts at minutes')).toHaveDisplayValue('');
  await enterTime('Starts at', '3', '35');
  await enterTime('Ends at', '2', '10');
  await fireEvent.press(screen.getByText('Set'));
  expect(props.onPatch).not.toHaveBeenCalled();

  await enterTime('Starts at', '2', '10');
  await enterTime('Ends at', '3', '35');
  await fireEvent.press(screen.getByText('Set'));
  expect(props.onPatch).toHaveBeenCalledWith({ introStartSec: 130, introSec: 85 });
});
