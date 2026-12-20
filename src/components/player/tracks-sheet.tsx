// src/components/player/tracks-sheet.tsx
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { VideoPlayer } from 'expo-video';
import type { SubtitleTrack, AudioTrack } from 'expo-video';

import { PressableScale } from '@/components/pressable-scale';
import { useTheme } from '@/theme/theme-provider';
import {
  AUDIO_BOOST_LEVELS,
  DEFAULT_AUDIO_BOOST_MB,
  formatAudioBoost,
  type AudioBoostGainMb,
} from '@/player/audio-boost';
import { ignoreIfReleased } from '@/player/released-object';
import { disambiguateLabels } from '@/player/disambiguate-labels';
import { unsupportedSuffix } from '@/player/audio-support';
import { formatDelay } from '@/subtitles/format-delay';
import type { UseSubtitles } from '@/subtitles/use-subtitles';

interface TracksSheetProps {
  player: VideoPlayer;
  subtitleTracks: SubtitleTrack[];
  audioTracks: AudioTrack[];
  activeSubtitle: SubtitleTrack | null;
  activeAudio: AudioTrack | null;
  subtitles: UseSubtitles;
  onAdjustDelay: () => void;
  onSearchSubtitles?: () => void;
  audioBoostMb?: AudioBoostGainMb;
  onSelectAudioBoost?: (gainMb: AudioBoostGainMb) => void;
  onUserSelectSubtitle: (track: SubtitleTrack | null, index: number) => void;
  onUserSelectAudio: (track: AudioTrack, index: number) => void;
  onUserPickExternal: () => void;
  onClose: () => void;
}

export function TracksSheet({
  player,
  subtitleTracks,
  audioTracks,
  activeSubtitle,
  activeAudio,
  subtitles,
  onAdjustDelay,
  onSearchSubtitles,
  audioBoostMb,
  onSelectAudioBoost,
  onUserSelectSubtitle,
  onUserSelectAudio,
  onUserPickExternal,
  onClose,
}: TracksSheetProps) {
  const { colors, spacing, radius } = useTheme();

  function handleSelectSubtitle(track: SubtitleTrack | null, index: number) {
    if (track !== null) subtitles.clearSubtitle();
    ignoreIfReleased(() => {
      player.subtitleTrack = track;
      onUserSelectSubtitle(track, index);
    }, 'selectSubtitle');
    onClose();
  }

  function handleSelectAudio(track: AudioTrack, index: number) {
    ignoreIfReleased(() => {
      player.audioTrack = track;
      onUserSelectAudio(track, index);
    }, 'selectAudio');
    onClose();
  }

  const hasSubtitles = subtitleTracks.length > 0;
  const hasAudioTracks = audioTracks.length > 1; // Only show track list if multiple audio tracks
  const showAudioSection = hasAudioTracks || Boolean(onSelectAudioBoost);
  const currentBoostMb = audioBoostMb ?? DEFAULT_AUDIO_BOOST_MB;

  // Containers routinely ship two streams both labelled "English" (full and
  // forced, or SDH). Numbering them is the difference between a choice and a
  // coin toss.
  const subtitleLabels = disambiguateLabels(
    subtitleTracks.map((t) => t.label || t.language),
  );
  const audioLabels = disambiguateLabels(audioTracks.map((t) => t.label || t.language));

  const pickedFileLabel =
    subtitles.active !== null && subtitles.active.relativePath === null
      ? subtitles.active.name
      : null;

  const pickedSecondaryFileLabel =
    subtitles.secondaryActive !== null && subtitles.secondaryActive.relativePath === null
      ? subtitles.secondaryActive.name
      : null;

  const secondaryCandidates = subtitles.candidates.filter(
    (c) =>
      subtitles.active?.relativePath == null ||
      c.relativePath !== subtitles.active.relativePath,
  );

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surfaceContainerLow ?? colors.surface ?? '#1e1e1e',
              borderRadius: radius.xl,
              paddingTop: spacing.lg,
              paddingBottom: spacing.xl,
              marginHorizontal: spacing.md,
            },
          ]}>
          <View style={[styles.handle, { backgroundColor: colors.outline ?? '#555' }]} />

          <ScrollView showsVerticalScrollIndicator={false}>
            {showAudioSection && (
              <>
                <Text
                  style={[
                    styles.sectionTitle,
                    {
                      color: colors.onSurfaceVariant ?? '#aaa',
                      marginHorizontal: spacing.lg,
                    },
                  ]}>
                  Audio
                </Text>

                {onSelectAudioBoost && (
                  <View
                    style={[
                      styles.boostSection,
                      { paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.xs },
                    ]}>
                    <Text style={[styles.boostLabel, { color: colors.onSurface ?? '#fff' }]}>
                      Audio Boost
                    </Text>
                    <View style={styles.boostChips}>
                      {AUDIO_BOOST_LEVELS.map((level) => {
                        const isSelected = currentBoostMb === level;
                        return (
                          <PressableScale
                            key={level}
                            onPress={() => onSelectAudioBoost(level)}
                            style={[
                              styles.boostChip,
                              {
                                backgroundColor: isSelected
                                  ? (colors.primary ?? '#90caf9')
                                  : (colors.surfaceContainerHigh ??
                                    colors.surfaceVariant ??
                                    'rgba(255,255,255,0.1)'),
                                borderRadius: radius.pill,
                              },
                            ]}>
                            <Text
                              style={[
                                styles.boostChipText,
                                {
                                  color: isSelected
                                    ? (colors.onPrimary ?? '#000')
                                    : (colors.onSurface ?? '#fff'),
                                },
                              ]}>
                              {formatAudioBoost(level)}
                            </Text>
                          </PressableScale>
                        );
                      })}
                    </View>
                  </View>
                )}

                {hasAudioTracks &&
                  audioTracks.map((track, i) => {
                    // A track no decoder can play is shown, named, and inert: a
                    // tap neither selects it nor closes the sheet.
                    const suffix = unsupportedSuffix(track);
                    return (
                      <TrackRow
                        key={track.id ?? `audio-${i}`}
                        label={suffix ? audioLabels[i] + suffix : audioLabels[i]}
                        isActive={
                          activeAudio !== null &&
                          (track.id !== undefined
                            ? track.id === activeAudio.id
                            : track.language === activeAudio.language)
                        }
                        disabled={suffix !== null}
                        onPress={suffix ? undefined : () => handleSelectAudio(track, i)}
                        colors={colors}
                        spacing={spacing}
                      />
                    );
                  })}
              </>
            )}

            <Text
              style={[
                styles.sectionTitle,
                {
                  color: colors.onSurfaceVariant ?? '#aaa',
                  marginHorizontal: spacing.lg,
                  marginTop: showAudioSection ? spacing.md : 0,
                },
              ]}>
              External subtitles
            </Text>

            {/* Off leads the list and carries the tick when nothing external is
                loaded — the same shape as the embedded section below, so the
                two sections can be read at a glance as "which one is on". */}
            <TrackRow
              label="Off"
              isActive={subtitles.active === null}
              onPress={() => {
                const wasExternalOnly = subtitles.active !== null && activeSubtitle === null;
                subtitles.clearSubtitle();
                if (wasExternalOnly) onUserSelectSubtitle(null, -1);
                onClose();
              }}
              colors={colors}
              spacing={spacing}
            />

            {/* A file picked through the system picker has no relativePath, so
                it matches no candidate row and would otherwise leave the whole
                section looking inert while its subtitles are on screen. Give it
                a row of its own. It is display-only: selecting the thing that
                is already selected does nothing. */}
            {pickedFileLabel !== null && (
              <TrackRow label={pickedFileLabel} isActive colors={colors} spacing={spacing} />
            )}

            {subtitles.candidates.map((candidate) => (
              <TrackRow
                key={candidate.relativePath}
                /* relativePath, not name: 'Movie.en.srt' and 'Subs/Movie.en.srt'
                   share a basename, and the path is what tells them apart. */
                label={candidate.relativePath}
                isActive={
                  subtitles.active?.relativePath != null &&
                  subtitles.active.relativePath === candidate.relativePath
                }
                onPress={() => {
                  void subtitles.selectCandidate(candidate, onUserPickExternal);
                  onClose();
                }}
                colors={colors}
                spacing={spacing}
              />
            ))}

            {subtitles.needsPermission && (
              <TrackRow
                label="Allow access to subtitle files…"
                isActive={false}
                onPress={() => {
                  void subtitles.requestAccess();
                  onClose();
                }}
                colors={colors}
                spacing={spacing}
              />
            )}

            <TrackRow
              label="Load from file…"
              isActive={false}
              onPress={() => {
                void subtitles.pickFromFile(onUserPickExternal);
                onClose();
              }}
              colors={colors}
              spacing={spacing}
            />

            {subtitles.active && (
              <TrackRow
                /* The current offset rides on the label so the sheet answers
                   "is it shifted, and by how much" without opening the bar. */
                label={
                  subtitles.delayMs === 0
                    ? 'Adjust delay…'
                    : `Adjust delay… (${formatDelay(subtitles.delayMs)})`
                }
                isActive={false}
                onPress={() => {
                  onAdjustDelay();
                  onClose();
                }}
                colors={colors}
                spacing={spacing}
              />
            )}

            {subtitles.cues.length > 0 && onSearchSubtitles && (
              <TrackRow
                label="Search dialogue…"
                isActive={false}
                onPress={() => {
                  onSearchSubtitles();
                  onClose();
                }}
                colors={colors}
                spacing={spacing}
              />
            )}

            {subtitles.active !== null && (
              <>
                <Text
                  style={[
                    styles.sectionTitle,
                    {
                      color: colors.onSurfaceVariant ?? '#aaa',
                      marginHorizontal: spacing.lg,
                      marginTop: spacing.md,
                    },
                  ]}>
                  Secondary subtitle (Dual)
                </Text>

                <TrackRow
                  label="Off"
                  isActive={subtitles.secondaryActive === null}
                  onPress={() => {
                    subtitles.clearSecondarySubtitle();
                    onClose();
                  }}
                  colors={colors}
                  spacing={spacing}
                />

                {pickedSecondaryFileLabel !== null && (
                  <TrackRow
                    label={pickedSecondaryFileLabel}
                    isActive
                    colors={colors}
                    spacing={spacing}
                  />
                )}

                {secondaryCandidates.map((candidate) => (
                  <TrackRow
                    key={`secondary-${candidate.relativePath}`}
                    label={candidate.relativePath}
                    isActive={
                      subtitles.secondaryActive?.relativePath != null &&
                      subtitles.secondaryActive.relativePath === candidate.relativePath
                    }
                    onPress={() => {
                      void subtitles.selectSecondaryCandidate(candidate);
                      onClose();
                    }}
                    colors={colors}
                    spacing={spacing}
                  />
                ))}

                <TrackRow
                  label="Load secondary from file…"
                  isActive={false}
                  onPress={() => {
                    void subtitles.pickSecondaryFromFile();
                    onClose();
                  }}
                  colors={colors}
                  spacing={spacing}
                />
              </>
            )}

            {hasSubtitles && (
              <>
                {/* "Subtitles" alone read as the master switch, so its Off row
                    looked like it contradicted the external subtitles actually
                    on screen. Naming the source removes the contradiction. */}
                <Text style={[styles.sectionTitle, { color: colors.onSurfaceVariant ?? '#aaa', marginHorizontal: spacing.lg, marginTop: spacing.md }]}>
                  Embedded subtitles
                </Text>

                {/* Off row */}
                <TrackRow
                  label="Off"
                  isActive={activeSubtitle === null}
                  onPress={() => handleSelectSubtitle(null, -1)}
                  colors={colors}
                  spacing={spacing}
                />

                {subtitleTracks.map((track, i) => (
                  <TrackRow
                    key={track.id ?? `sub-${i}`}
                    label={subtitleLabels[i]}
                    isActive={
                      activeSubtitle !== null &&
                      (track.id !== undefined
                        ? track.id === activeSubtitle.id
                        : track.language === activeSubtitle.language)
                    }
                    onPress={() => handleSelectSubtitle(track, i)}
                    colors={colors}
                    spacing={spacing}
                  />
                ))}
              </>
            )}

          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function swallowPress() {}

function TrackRow({
  label,
  isActive,
  disabled,
  onPress,
  colors,
  spacing,
}: {
  label: string;
  isActive?: boolean;
  /** Dimmed and announced as disabled; pair with no onPress. */
  disabled?: boolean;
  /** Omit for a display-only row: it neither scales under a finger nor
      advertises a tap that does nothing. */
  onPress?: () => void;
  colors: Record<string, string>;
  spacing: { xs: number; sm: number; md: number; lg: number; xl: number; xxl: number };
}) {
  const rowStyle = [
    styles.trackRow,
    { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
    disabled && styles.disabledRow,
  ];
  const content = (
    <>
      <Text
        style={[
          styles.trackLabel,
          {
            color: isActive ? (colors.primary ?? '#90caf9') : (colors.onSurface ?? '#fff'),
            fontWeight: isActive ? '600' : '400',
          },
        ]}
        numberOfLines={1}
        ellipsizeMode="middle">
        {label}
      </Text>
      {isActive && (
        <Text style={[styles.checkmark, { color: colors.primary ?? '#90caf9' }]}>{'✓'}</Text>
      )}
    </>
  );

  if (!onPress && disabled) {
    // An inert row: a plain Pressable that does nothing, so the tap stops here
    // instead of falling through to the backdrop and closing the sheet.
    return (
      <Pressable onPress={swallowPress} style={rowStyle} accessibilityState={{ disabled: true }}>
        {content}
      </Pressable>
    );
  }
  if (!onPress) return <View style={rowStyle}>{content}</View>;
  return (
    <PressableScale onPress={onPress} style={rowStyle}>
      {content}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '60%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  disabledRow: {
    opacity: 0.38,
  },
  trackLabel: {
    fontSize: 15,
    flexShrink: 1,
    marginRight: 8,
  },
  checkmark: {
    fontSize: 16,
  },
  boostSection: {
    gap: 8,
    paddingBottom: 4,
  },
  boostLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  boostChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  boostChip: {
    minHeight: 34,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boostChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
