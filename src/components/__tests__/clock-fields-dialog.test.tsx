import { fireEvent, render, screen } from '@testing-library/react-native';

import { ClockFieldsDialog } from '../clock-fields-dialog';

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

const fields = [
  { label: 'Starts at', initialSec: 130 },
  { label: 'Ends at', initialSec: 215 },
];

async function renderDialog(overrides: Partial<Parameters<typeof ClockFieldsDialog>[0]> = {}) {
  const props = {
    visible: true,
    title: 'Intro times',
    fields,
    isValid: jest.fn((values: (number | null)[]) => values.every((value) => value !== null)),
    onCancel: jest.fn(),
    onConfirm: jest.fn(),
    ...overrides,
  };
  await render(<ClockFieldsDialog {...props} />);
  return { props };
}

it('prefills each field and confirms edited values', async () => {
  const { props } = await renderDialog();
  await screen.findByText('Intro times');
  expect(screen.getByLabelText('Starts at minutes')).toHaveDisplayValue('2');
  expect(screen.getByLabelText('Starts at seconds')).toHaveDisplayValue('10');
  expect(screen.getByLabelText('Ends at minutes')).toHaveDisplayValue('3');
  expect(screen.getByLabelText('Ends at seconds')).toHaveDisplayValue('35');
  await fireEvent.changeText(screen.getByLabelText('Ends at minutes'), '4');
  await fireEvent.press(screen.getByText('Set'));
  expect(props.onConfirm).toHaveBeenCalledWith([130, 275]);
});

it('passes null for an unparseable field and keeps Set inactive', async () => {
  const { props } = await renderDialog();
  await screen.findByText('Intro times');
  await fireEvent.changeText(screen.getByLabelText('Starts at seconds'), '75');
  expect(props.isValid).toHaveBeenLastCalledWith([null, 215]);
  await fireEvent.press(screen.getByText('Set'));
  expect(props.onConfirm).not.toHaveBeenCalled();
});

it('starts empty for a field with no initial value', async () => {
  await renderDialog({ fields: [{ label: 'Intro length', initialSec: null }] });
  await screen.findByText('Intro times');
  expect(screen.getByLabelText('Intro length minutes')).toHaveDisplayValue('');
  expect(screen.getByLabelText('Intro length seconds')).toHaveDisplayValue('');
});

it('cancels', async () => {
  const { props } = await renderDialog();
  await fireEvent.press(await screen.findByText('Cancel'));
  expect(props.onCancel).toHaveBeenCalledTimes(1);
  expect(props.onConfirm).not.toHaveBeenCalled();
});

it('renders nothing when not visible', async () => {
  await renderDialog({ visible: false });
  expect(screen.queryByText('Intro times')).toBeNull();
});

it('keeps the dialog visible while typing in landscape (no full-screen keyboard)', async () => {
  await renderDialog();
  for (const label of ['Starts at minutes', 'Starts at seconds', 'Ends at minutes', 'Ends at seconds']) {
    expect(screen.getByLabelText(label)).toHaveProp('disableFullscreenUI', true);
  }
});
