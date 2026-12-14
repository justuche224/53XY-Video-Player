import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, ToastAndroid, View } from 'react-native';

import { AppBar } from '@/components/app-bar';
import { AppText } from '@/components/app-text';
import { ListItem } from '@/components/list-item';
import { Screen } from '@/components/screen';
import { SettingsGroup } from '@/components/settings-group';
import { SettingSwitch } from '@/components/setting-switch';
import { getMoments } from '@/db/moments-repo';
import { clearAllMoments, pendingRestoreCount, restoreMomentsFromManifest } from '@/moments/moments-store';
import { frameBytes, invalidateMomentsDir, momentsDirIsShared } from '@/moments/storage';
import { formatBytes } from '@/moments/restore-moments';
import { useBackgroundPlay } from '@/player/use-background-play';
import { usePictureInPicture } from '@/player/use-pip';
import { useAutoplayNext } from '@/player/use-autoplay-next';
import { BOOST_RATE_OPTIONS, DOUBLE_TAP_OPTIONS, SKIP_INTRO_OPTIONS } from '@/player/player-prefs';
import { usePlayerPrefs } from '@/player/use-player-prefs';
import { openAllFilesAccessSettings } from '@/subtitles/storage-access';
import {
  SUBTITLE_BG_OPTIONS,
  SUBTITLE_FONT_SIZES,
  SUBTITLE_POSITIONS,
  SUBTITLE_SIZES,
  type SubtitleBgOpacity,
  type SubtitlePosition,
  type SubtitleStyle,
} from '@/subtitles/subtitle-style';
import { useSubtitleStyle } from '@/subtitles/use-subtitle-style';
import { useTheme } from '@/theme/theme-provider';

const formatBgOption = (opacity: SubtitleBgOpacity) =>
  opacity === 0 ? 'Off' : opacity === 0.45 ? 'Soft' : 'Dark';

const formatPositionOption = (position: SubtitlePosition) =>
  position === 'low' ? 'Low' : position === 'high' ? 'High' : 'Default';

export default function PlayerSettingsScreen() {
  const router = useRouter();
  const db = useSQLiteContext();
  const { spacing } = useTheme();
  const { backgroundPlay, setBackgroundPlay } = useBackgroundPlay();
  const { pictureInPicture, setPictureInPicture } = usePictureInPicture();
  const { autoplayNext, setAutoplayNext } = useAutoplayNext();
  const {
    style: subtitleStyle,
    setSize: setSubtitleSize,
    setBgOpacity: setSubtitleBgOpacity,
    setPosition: setSubtitlePosition,
    setBold: setSubtitleBold,
  } = useSubtitleStyle();
  const {
    doubleTapSec, setDoubleTapSec,
    boostRate, setBoostRate,
    skipIntroSec, setSkipIntroSec,
    rememberSpeed, setRememberSpeed,
    resumeRewind, setResumeRewind,
  } = usePlayerPrefs();

  // `momentsDirIsShared()` is not a pure read — through `ensureMomentsDir()`
  // it creates directories and a `.nomedia` file — so it must not run during
  // render. Start from a plain default and let the focus effect below fill
  // in the real answer.
  const [momentsShared, setMomentsShared] = useState(false);

  const [stats, setStats] = useState({ count: 0, bytes: 0, restorable: 0 });

  const loadStats = useCallback(async (isCancelled?: () => boolean) => {
    try {
      const all = await getMoments(db);
      if (isCancelled?.()) return;
      const restorable = await pendingRestoreCount(db);
      if (isCancelled?.()) return;
      setStats({
        count: all.length,
        bytes: frameBytes(all),
        restorable,
      });
    } catch (e) {
      console.warn('[moments] could not load store statistics:', e);
    }
  }, [db]);

  // Re-probe on focus: the user may have just granted All files access from
  // the system settings screen and come straight back here rather than to
  // the player, where the same re-probe also happens.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      if (!momentsDirIsShared()) invalidateMomentsDir();
      setMomentsShared(momentsDirIsShared());
      void loadStats(() => cancelled);
      return () => {
        cancelled = true;
      };
    }, [loadStats]),
  );

  // A double tap would otherwise run two restores against the same manifest.
  const restoreInFlightRef = useRef(false);
  const onRestore = useCallback(() => {
    if (restoreInFlightRef.current) return;
    restoreInFlightRef.current = true;
    restoreMomentsFromManifest(db)
      .then((n) => {
        if (Platform.OS === 'android') {
          ToastAndroid.show(
            n === 1 ? 'Restored 1 moment' : `Restored ${n} moments`,
            ToastAndroid.SHORT,
          );
        }
        void loadStats();
      })
      .catch((e) => {
        console.warn('[moments] restore failed:', e);
        Alert.alert('Restore failed', 'Could not read the moments backup folder.');
      })
      .finally(() => {
        restoreInFlightRef.current = false;
      });
  }, [db, loadStats]);

  const onClearAll = useCallback(() => {
    if (stats.count === 0) return;
    Alert.alert(
      'Delete all moments',
      `Delete all ${stats.count} moment${stats.count === 1 ? '' : 's'}? The saved frames go too. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete all',
          style: 'destructive',
          onPress: () => {
            clearAllMoments(db)
              .then(() => loadStats())
              .catch((e) => {
                console.warn('[moments] clear-all failed:', e);
                Alert.alert('Delete failed', 'Could not delete every moment.');
              });
          },
        },
      ],
    );
  }, [db, loadStats, stats.count]);

  return (
    <Screen style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
      <AppBar title="Player" variant="detail" onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xl * 2 }}
        bounces
        overScrollMode="always">
        <SettingsGroup insetDividers={false}>
          <SettingSwitch label="Play video in background" value={backgroundPlay} onValueChange={setBackgroundPlay} />
          <SettingSwitch label="Picture in Picture" value={pictureInPicture} onValueChange={setPictureInPicture} />
          <SettingSwitch label="Autoplay next episode" value={autoplayNext} onValueChange={setAutoplayNext} />
        </SettingsGroup>

        <SettingsGroup insetDividers={false}>
          <ListItem
            icon="bookmark-outline"
            title="Moments storage"
            subtitle={
              momentsShared
                ? 'Internal storage (survives uninstall)'
                : 'Inside the app (removed if you uninstall)'
            }
            onPress={momentsShared ? undefined : () => void openAllFilesAccessSettings()}
          />
          <ListItem
            title="Saved moments"
            subtitle={`${stats.count} saved · ${formatBytes(stats.bytes)}`}
          />
          <ListItem
            title="Restore from backup"
            subtitle={
              stats.restorable > 0
                ? `${stats.restorable} found in the moments folder`
                : 'Nothing to restore'
            }
            onPress={stats.restorable > 0 ? onRestore : undefined}
          />
          <ListItem
            title="Delete all moments"
            subtitle="Removes every moment and its saved frame"
            onPress={stats.count > 0 ? onClearAll : undefined}
          />
        </SettingsGroup>

        <SettingsGroup insetDividers={false}>
          <SubtitleAppearanceHeader />
          <SubtitlePreviewBox styleConfig={subtitleStyle} />
          <PlayerSettingChips
            label="Text size"
            options={SUBTITLE_SIZES}
            selected={subtitleStyle.size}
            formatOption={(size) => size.toUpperCase()}
            onSelect={setSubtitleSize}
          />
          <PlayerSettingChips
            label="Background"
            options={SUBTITLE_BG_OPTIONS}
            selected={subtitleStyle.bgOpacity}
            formatOption={formatBgOption}
            onSelect={setSubtitleBgOpacity}
          />
          <PlayerSettingChips
            label="Position"
            options={SUBTITLE_POSITIONS}
            selected={subtitleStyle.position}
            formatOption={formatPositionOption}
            onSelect={setSubtitlePosition}
          />
          <SettingSwitch
            label="Bold subtitle text"
            value={subtitleStyle.bold}
            onValueChange={setSubtitleBold}
          />
        </SettingsGroup>

        <SettingsGroup insetDividers={false}>
          <PlayerSettingChips
            label="Double-tap seek"
            options={DOUBLE_TAP_OPTIONS}
            selected={doubleTapSec}
            formatOption={(sec) => `${sec}s`}
            onSelect={setDoubleTapSec}
          />
          <PlayerSettingChips
            label="Hold-to-boost speed"
            options={BOOST_RATE_OPTIONS}
            selected={boostRate}
            formatOption={(rate) => `${rate}×`}
            onSelect={setBoostRate}
          />
          <PlayerSettingChips
            label="Skip intro"
            options={SKIP_INTRO_OPTIONS}
            selected={skipIntroSec}
            formatOption={(sec) => sec === 0 ? 'Off' : `+${sec}s`}
            onSelect={setSkipIntroSec}
          />
          <SettingSwitch
            label="Keep speed across episodes"
            value={rememberSpeed}
            onValueChange={setRememberSpeed}
          />
          <SettingSwitch
            label="Rewind a little when resuming"
            value={resumeRewind}
            onValueChange={setResumeRewind}
          />
        </SettingsGroup>
      </ScrollView>
    </Screen>
  );
}

function PlayerSettingChips<T extends string | number>({
  label,
  options,
  selected,
  formatOption,
  onSelect,
}: {
  label: string;
  options: readonly T[];
  selected: T;
  formatOption: (option: T) => string;
  onSelect: (option: T) => void;
}) {
  const { colors, spacing, radius } = useTheme();

  return (
    <View style={{ padding: spacing.md, gap: spacing.sm }}>
      <AppText variant="body" style={{ color: colors.onSurface }}>{label}</AppText>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {options.map((option) => {
          const active = selected === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(option)}
              style={{
                flex: 1,
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: radius.pill,
                backgroundColor: active
                  ? (colors.primary ?? '#90caf9')
                  : (colors.surfaceContainerHigh ?? colors.surfaceVariant ?? '#222'),
              }}>
              <AppText
                variant="label"
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{
                  color: active
                    ? (colors.onPrimary ?? '#000')
                    : (colors.onSurfaceVariant ?? '#aaa'),
                }}>
                {formatOption(option)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function SubtitleAppearanceHeader() {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.md }}>
      <AppText variant="label" style={{ color: colors.onSurfaceVariant }}>
        Subtitle appearance
      </AppText>
    </View>
  );
}

const PREVIEW_BOTTOM_PADDING: Record<SubtitlePosition, number> = {
  low: 8,
  default: 18,
  high: 34,
};

function SubtitlePreviewBox({ styleConfig }: { styleConfig: SubtitleStyle }) {
  const { spacing, radius } = useTheme();
  const primarySize = SUBTITLE_FONT_SIZES[styleConfig.size];
  const secondarySize = Math.round(primarySize * 0.85);
  const fontWeight = styleConfig.bold ? '700' : '500';
  const pillStyle = styleConfig.bgOpacity > 0
    ? [previewStyles.pill, { backgroundColor: `rgba(0,0,0,${styleConfig.bgOpacity})` }]
    : undefined;

  return (
    <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm }}>
      <View
        style={[
          previewStyles.box,
          {
            borderRadius: radius.md,
            paddingBottom: PREVIEW_BOTTOM_PADDING[styleConfig.position],
          },
        ]}>
        <View style={[previewStyles.lineWrap, pillStyle]}>
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={[
              previewStyles.text,
              previewStyles.secondaryText,
              { fontSize: secondarySize, fontWeight },
            ]}>
            ¿Listos para la siguiente escena?
          </Text>
        </View>
        <View style={[previewStyles.lineWrap, pillStyle]}>
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={[
              previewStyles.text,
              { fontSize: primarySize, fontWeight },
            ]}>
            Ready for the next scene?
          </Text>
        </View>
      </View>
    </View>
  );
}

const previewStyles = StyleSheet.create({
  box: {
    height: 124,
    backgroundColor: '#12151c',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 5,
    overflow: 'hidden',
  },
  lineWrap: {
    maxWidth: '100%',
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
  },
  text: {
    color: '#fff',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  secondaryText: {
    color: 'rgba(255,255,255,0.88)',
  },
});
