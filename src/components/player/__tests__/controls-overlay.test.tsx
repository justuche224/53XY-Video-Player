import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ControlsOverlay } from '../controls-overlay';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  useAnimatedStyle: (style: () => object) => style(),
  useSharedValue: (value: unknown) => ({ value }),
  withTiming: (value: unknown) => value,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('hides the controls three seconds after the last touch, not after they appeared', async () => {
  const onAutoHide = jest.fn();
  await render(
    <ControlsOverlay playing visible onAutoHide={onAutoHide}>
      <Text>1.5×</Text>
    </ControlsOverlay>,
  );

  // Stepping through the speeds: each tap comes within the three seconds.
  for (let tap = 0; tap < 4; tap++) {
    await wait(2000);
    await fireEvent(screen.getByText('1.5×'), 'touchStart');
  }
  await wait(2900);
  expect(onAutoHide).not.toHaveBeenCalled();

  await wait(200);
  expect(onAutoHide).toHaveBeenCalledTimes(1);
});

it('keeps the controls up while paused, touched or not', async () => {
  const onAutoHide = jest.fn();
  await render(
    <ControlsOverlay playing={false} visible onAutoHide={onAutoHide}>
      <Text>1.5×</Text>
    </ControlsOverlay>,
  );
  await fireEvent(screen.getByText('1.5×'), 'touchStart');
  await wait(10_000);
  expect(onAutoHide).not.toHaveBeenCalled();
});
