import { fireEvent, render, screen } from '@testing-library/react-native';

import { PlaybackErrorCard } from '../playback-error-card';

jest.mock('../player-pressable-scale', () => {
  const { Pressable } = require('react-native');
  return { PlayerPressableScale: Pressable };
});
jest.mock('@expo/vector-icons', () => ({ MaterialIcons: () => null }));
jest.mock('@/theme/theme-provider', () => ({
  useTheme: () => ({
    colors: {},
    spacing: require('@/theme/resolve-theme').SPACING,
    radius: require('@/theme/resolve-theme').RADIUS,
  }),
}));

describe('PlaybackErrorCard', () => {
  it('says what happened and offers both ways on', async () => {
    const onRetry = jest.fn();
    const onPlayNext = jest.fn();
    await render(
      <PlaybackErrorCard reason="The file was moved or deleted." onRetry={onRetry} onPlayNext={onPlayNext} />,
    );
    expect(screen.getByText("Can't play this video")).toBeOnTheScreen();
    expect(screen.getByText('The file was moved or deleted.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Try again'));
    expect(onRetry).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByText('Play next'));
    expect(onPlayNext).toHaveBeenCalledTimes(1);
  });

  it('leaves out Play next when nothing follows', async () => {
    await render(<PlaybackErrorCard reason="x" onRetry={jest.fn()} />);
    expect(screen.queryByText('Play next')).toBeNull();
    expect(screen.getByText('Try again')).toBeOnTheScreen();
  });
});
