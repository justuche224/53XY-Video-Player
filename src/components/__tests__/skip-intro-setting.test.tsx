import { fireEvent, render, screen } from '@testing-library/react-native';

import { SkipIntroSetting } from '../settings/skip-intro-setting';

jest.mock('@/components/pressable-scale', () => ({
  PressableScale: require('react-native').Pressable,
}));
jest.mock('@/theme/theme-provider', () => ({
  useTheme: () => ({
    colors: { onSurface: '#fff', onSurfaceVariant: '#aaa', outline: '#555', primary: '#abc', onPrimary: '#000' },
    spacing: require('@/theme/resolve-theme').SPACING,
    radius: require('@/theme/resolve-theme').RADIUS,
    icon: { sm: 18 },
  }),
}));

const onChange = jest.fn();
beforeEach(() => jest.clearAllMocks());

it('shows presets and Custom…, and saves a preset', async () => {
  await render(<SkipIntroSetting value={85} onChange={onChange} />);
  for (const label of ['Off', '+60s', '+85s', '+90s', '+120s', 'Custom…']) {
    expect(screen.getByRole('button', { name: label })).toBeOnTheScreen();
  }
  expect(screen.getByRole('button', { name: '+85s' })).toBeSelected();
  await fireEvent.press(screen.getByRole('button', { name: '+90s' }));
  expect(onChange).toHaveBeenCalledWith(90);
});

it('shows a custom value on the last chip, selected', async () => {
  await render(<SkipIntroSetting value={107} onChange={onChange} />);
  expect(screen.getByRole('button', { name: '+1:47' })).toBeSelected();
  for (const label of ['Off', '+60s', '+85s', '+90s', '+120s']) {
    expect(screen.getByRole('button', { name: label })).not.toBeSelected();
  }
});

it('sets a custom length through the dialog', async () => {
  await render(<SkipIntroSetting value={85} onChange={onChange} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Custom…' }));
  expect(screen.getByLabelText('Intro length minutes')).toHaveDisplayValue('');
  await fireEvent.changeText(screen.getByLabelText('Intro length minutes'), '1');
  await fireEvent.changeText(screen.getByLabelText('Intro length seconds'), '47');
  await fireEvent.press(screen.getByText('Set'));
  expect(onChange).toHaveBeenCalledWith(107);
  expect(screen.queryByLabelText('Intro length minutes')).toBeNull();
});

it.each([['0', '00'], ['10', '01']])('refuses %s:%s', async (minutes, seconds) => {
  await render(<SkipIntroSetting value={85} onChange={onChange} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Custom…' }));
  await fireEvent.changeText(screen.getByLabelText('Intro length minutes'), minutes);
  await fireEvent.changeText(screen.getByLabelText('Intro length seconds'), seconds);
  await fireEvent.press(screen.getByText('Set'));
  expect(onChange).not.toHaveBeenCalled();
});
