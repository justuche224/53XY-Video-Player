import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { Seekbar } from '../seekbar';

type PanEvent = { x: number };
const mockPan: Record<string, (event: PanEvent) => void> = {};

jest.mock('react-native-gesture-handler', () => {
  const chain: Record<string, unknown> = {
    minDistance: () => chain,
    blocksExternalGesture: () => chain,
  };
  for (const name of ['onBegin', 'onUpdate', 'onEnd', 'onFinalize']) {
    chain[name] = (callback: (event: PanEvent) => void) => {
      mockPan[name] = callback;
      return chain;
    };
  }
  return {
    Gesture: { Pan: () => chain },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  };
});
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (callback: (...args: unknown[]) => void, ...args: unknown[]) => callback(...args),
}));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  useAnimatedStyle: (style: () => object) => style(),
  useReducedMotion: () => true,
  useSharedValue: (value: unknown) => require('react').useRef({ value }).current,
  withSpring: (value: unknown) => value,
}));
jest.mock('@/components/expressive-host', () => ({ ExpressiveHost: () => null, useCanUseCompose: () => false }));
jest.mock('@expo/ui/jetpack-compose', () => ({ LinearWavyProgressIndicator: () => null }));
jest.mock('@expo/ui/jetpack-compose/modifiers', () => ({ fillMaxWidth: () => null }));
jest.mock('@/theme/theme-provider', () => ({ useTheme: () => ({ colors: {} }) }));

const drag = (step: string, x = 50) => act(() => mockPan[step]({ x }));

it('says when a drag starts and ends, so the controls can stay up during it', async () => {
  const onScrubbingChange = jest.fn();
  const view = await render(
    <Seekbar positionSec={10} durationSec={100} onSeek={jest.fn()} onScrubbingChange={onScrubbingChange} />,
  );
  await fireEvent(screen.root!, 'layout', { nativeEvent: { layout: { width: 200, height: 20 } } });
  expect(onScrubbingChange).not.toHaveBeenCalled();

  await drag('onBegin');
  await drag('onUpdate', 80);
  await drag('onUpdate', 120);
  expect(onScrubbingChange.mock.calls).toEqual([[true]]);

  await drag('onEnd');
  await drag('onFinalize');
  expect(onScrubbingChange.mock.calls).toEqual([[true], [false]]);

  // Locked or sent to picture-in-picture with a finger still on the bar.
  await drag('onBegin');
  await view.unmount();
  expect(onScrubbingChange.mock.calls).toEqual([[true], [false], [true], [false]]);
});
