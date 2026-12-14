import { fireEvent, render, screen } from '@testing-library/react-native';
import type { AudioTrack, VideoPlayer } from 'expo-video';

import { AudioNotice } from '../player/audio-notice';
import { TracksSheet } from '../player/tracks-sheet';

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
jest.mock('@/components/pressable-scale', () => ({
  PressableScale: require('react-native').Pressable,
}));
jest.mock('@expo/vector-icons', () => ({ MaterialIcons: () => null }));
jest.mock('@/theme/theme-provider', () => ({
  useTheme: () => ({
    colors: { onSurface: '#fff', surfaceVariant: '#333', primary: '#abc', onPrimary: '#222' },
    spacing: require('@/theme/resolve-theme').SPACING,
    radius: require('@/theme/resolve-theme').RADIUS,
  }),
}));

describe('AudioNotice', () => {
  it('shows its message and calls onDismiss from the Dismiss control', async () => {
    const onDismiss = jest.fn();
    await render(
      <AudioNotice message="This video's audio (DTS) can't be played on this device" onDismiss={onDismiss} />,
    );
    expect(screen.getByText("This video's audio (DTS) can't be played on this device")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Dismiss'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('announces itself to screen readers', async () => {
    await render(<AudioNotice message="No audio" onDismiss={jest.fn()} />);
    // Not `accessible` (that would merge the Dismiss control into the banner
    // and hide it from TalkBack), so query the container through its text.
    const banner = screen.getByText('No audio').parent;
    expect(banner).toHaveProp('accessibilityRole', 'alert');
    expect(banner).toHaveProp('accessibilityLiveRegion', 'polite');
    expect(screen.getByLabelText('Dismiss')).toBeOnTheScreen();
  });
});

describe('TracksSheet audio rows', () => {
  const dts: AudioTrack = {
    id: 'a1', label: 'English', language: 'en', isDefault: true,
    codec: 'audio/vnd.dts', isSupported: false,
  };
  const aac: AudioTrack = {
    id: 'a2', label: 'French', language: 'fr', codec: 'audio/mp4a-latm', isSupported: true,
  };

  function setup() {
    const audioTrackSet = jest.fn();
    const player = {} as VideoPlayer;
    Object.defineProperty(player, 'audioTrack', { set: audioTrackSet, get: () => aac });
    const onUserSelectAudio = jest.fn();
    const subtitles = {
      active: null,
      secondaryActive: null,
      candidates: [],
      needsPermission: false,
      cues: [],
      delayMs: 0,
      clearSubtitle: jest.fn(),
      clearSecondarySubtitle: jest.fn(),
    } as unknown as Parameters<typeof TracksSheet>[0]['subtitles'];
    const props = {
      player,
      subtitleTracks: [],
      audioTracks: [dts, aac],
      activeSubtitle: null,
      activeAudio: aac,
      subtitles,
      onAdjustDelay: jest.fn(),
      onUserSelectSubtitle: jest.fn(),
      onUserSelectAudio,
      onUserPickExternal: jest.fn(),
      onClose: jest.fn(),
    };
    return { props, audioTrackSet, onUserSelectAudio, onClose: props.onClose };
  }

  it('marks the unsupported track and ignores presses on it', async () => {
    const { props, audioTrackSet, onUserSelectAudio, onClose } = setup();
    await render(<TracksSheet {...props} />);
    const row = screen.getByText('English · DTS — not supported');
    expect(row).toBeOnTheScreen();
    await fireEvent.press(row);
    expect(onUserSelectAudio).not.toHaveBeenCalled();
    expect(audioTrackSet).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('leaves a supported track label unchanged and selectable', async () => {
    const { props, audioTrackSet, onUserSelectAudio } = setup();
    await render(<TracksSheet {...props} />);
    await fireEvent.press(screen.getByText('French'));
    expect(audioTrackSet).toHaveBeenCalledWith(aac);
    expect(onUserSelectAudio).toHaveBeenCalledWith(aac, 1);
  });

  it('changes nothing when the support flag is absent (old build)', async () => {
    const { props } = setup();
    const legacy: AudioTrack[] = [
      { id: 'a1', label: 'English', language: 'en' },
      { id: 'a2', label: 'French', language: 'fr' },
    ];
    await render(<TracksSheet {...props} audioTracks={legacy} />);
    expect(screen.getByText('English')).toBeOnTheScreen();
    expect(screen.queryByText(/not supported/)).toBeNull();
  });
});
