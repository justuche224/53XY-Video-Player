import { fireEvent, render, screen } from '@testing-library/react-native';

import { BottomBar } from '../player/bottom-bar';

jest.mock('../player/seekbar', () => ({ Seekbar: () => null }));
jest.mock('../player/player-pressable-scale', () => {
  const { Pressable } = require('react-native');
  return {
    PlayerPressableScale: ({
      onPress,
      accessibilityLabel,
      children,
    }: {
      onPress?: () => void;
      accessibilityLabel?: string;
      children: React.ReactNode;
    }) => (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
        {children}
      </Pressable>
    ),
  };
});
jest.mock('@expo/vector-icons', () => ({ MaterialIcons: () => null }));
jest.mock('@/theme/theme-provider', () => ({
  useTheme: () => ({
    colors: { onSurface: '#fff', surfaceVariant: '#333', primary: '#abc', onPrimary: '#222' },
    spacing: require('@/theme/resolve-theme').SPACING,
    radius: require('@/theme/resolve-theme').RADIUS,
  }),
}));

const baseProps = {
  positionSec: 30,
  durationSec: 600,
  rate: 1,
  onSeek: jest.fn(),
  onCycleRate: jest.fn(),
  displayMode: 'fit' as const,
  onCycleDisplayMode: jest.fn(),
  onToggleAbLoop: jest.fn(),
};

it('offers the "What did they say?" button and calls the handler once per press', async () => {
  const onReplayLine = jest.fn();
  await render(<BottomBar {...baseProps} onReplayLine={onReplayLine} />);
  const button = screen.getByLabelText('What did they say?');
  expect(button).toBeOnTheScreen();
  await fireEvent.press(button);
  expect(onReplayLine).toHaveBeenCalledTimes(1);
});

it('leaves the button out when no handler is given', async () => {
  await render(<BottomBar {...baseProps} />);
  expect(screen.queryByLabelText('What did they say?')).toBeNull();
});
