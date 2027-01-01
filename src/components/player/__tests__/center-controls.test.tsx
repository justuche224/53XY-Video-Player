import { act, render, screen } from '@testing-library/react-native';

import { CenterControls } from '../center-controls';
import { PlayerGestureRelationsProvider, type PlayerGestureRelations } from '../player-gesture-relations';

type Tap = { blocks: unknown[]; onEnd?: (event: object, success: boolean) => void };
const mockTaps: Tap[] = [];

jest.mock('react-native-gesture-handler', () => ({
  Gesture: {
    Tap: () => {
      const tap: Tap = { blocks: [] };
      mockTaps.push(tap);
      const chain: Record<string, unknown> = {
        maxDuration: () => chain,
        onBegin: () => chain,
        onFinalize: () => chain,
        onEnd: (callback: Tap['onEnd']) => {
          tap.onEnd = callback;
          return chain;
        },
        blocksExternalGesture: (...gestures: unknown[]) => {
          tap.blocks = gestures;
          return chain;
        },
      };
      return chain;
    },
  },
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (callback: (...args: unknown[]) => void, ...args: unknown[]) => callback(...args),
}));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: {
    View: require('react-native').View,
    createAnimatedComponent: (component: unknown) => component,
  },
  useAnimatedStyle: (style: () => object) => style(),
  useReducedMotion: () => true,
  useSharedValue: (value: unknown) => require('react').useRef({ value }).current,
  withSpring: (value: unknown) => value,
  withTiming: (value: unknown) => value,
}));
jest.mock('@expo/vector-icons', () => ({ MaterialIcons: () => null }));

const videoGestures: PlayerGestureRelations = [{ current: undefined }, { current: undefined }];

beforeEach(() => {
  mockTaps.length = 0;
});

// Without this, the same tap also reaches the video behind the button and
// hides the controls: pressing pause would take every other button away.
it('keeps a tap on play or pause from also counting as a tap on the video', async () => {
  const onToggle = jest.fn();
  const onPrev = jest.fn();
  const onNext = jest.fn();
  await render(
    <PlayerGestureRelationsProvider value={videoGestures}>
      <CenterControls playing onToggle={onToggle} onPrev={onPrev} onNext={onNext} hasPrev hasNext />
    </PlayerGestureRelationsProvider>,
  );

  expect(mockTaps.map((tap) => tap.blocks)).toEqual([videoGestures, videoGestures, videoGestures]);

  await act(() => mockTaps[1].onEnd?.({}, true));
  expect(onToggle).toHaveBeenCalledTimes(1);
  expect(onPrev).not.toHaveBeenCalled();
  expect(onNext).not.toHaveBeenCalled();
});

it('says what the middle button will do', async () => {
  const view = await render(<CenterControls playing onToggle={jest.fn()} />);
  expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  await view.rerender(<CenterControls playing={false} onToggle={jest.fn()} />);
  expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
  await view.rerender(<CenterControls playing={false} isEnded onToggle={jest.fn()} />);
  expect(screen.getByRole('button', { name: 'Replay' })).toBeTruthy();
});
