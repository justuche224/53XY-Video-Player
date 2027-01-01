// src/app/player.tsx
import { MaterialIcons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams, useRoute, useRouter } from 'expo-router';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Brightness from 'expo-brightness';
import * as Haptics from 'expo-haptics';
import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import { VideoView } from 'expo-video';
import type { SubtitleTrack, AudioTrack, TimeUpdateEventPayload, VideoPlayer } from 'expo-video';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, PixelRatio, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { AppStateStatus } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { chapterMarks } from '@/chapters/chapter-marks';
import type { Chapter } from '@/chapters/mkv-chapters';
import { useChapters } from '@/chapters/use-chapters';
import {
  EMBEDDED_SUBTITLE_OFF,
  getDisplayMode,
  getEmbeddedSubtitleChoice,
  getProgressForVideo,
  getSubtitlePrefs,
  setDisplayMode,
  setEmbeddedSubtitleId,
  setVideosPlayedState,
  upsertProgress,
} from '@/db/progress-repo';
import { EMPTY_SHOW_PREFS, getShowPrefs } from '@/db/show-prefs-repo';
import { getMomentsForVideo } from '@/db/moments-repo';
import { buildProgress, shouldWrite } from '@/player/progress-writer';
import { abLoopFractions, advanceAbLoop, loopBackTarget, type AbLoopState } from '@/player/ab-loop';
import { formatTime } from '@/player/format-time';
import { markerFractions } from '@/player/moment-markers';
import { adjacentMoment, nearestMomentForScrub } from '@/player/moment-nav';
import { useAudioBoost } from '@/player/use-audio-boost';
import {
  cycleMode, isDisplayMode, maxPinchScale, modeLabel, restingScale, snapZoom,
  type DisplayMode, type ZoomState,
} from '@/player/zoom';
import {
  introMarkFits, resolveIntroMark, showRestingSkipIntro, skipIntroAction, subtitlesLifted,
} from '@/player/intro';
import { readResumeRewind } from '@/player/player-prefs';
import { positionToStoreSec, resumeTargetMs, shouldResume, type ResumeGap } from '@/player/resume';
import {
  endReplay,
  pickReplaySource,
  pressReplay,
  REPLAY_IDLE,
  tickReplay,
  type ReplaySource,
  type ReplayState,
} from '@/player/replay-line';
import { ignoreIfReleased } from '@/player/released-object';
import { seekTarget, tapZone } from '@/player/seek';
import { doubleTapAction } from '@/player/double-tap';
import { panAxis, panHalf, clamp01, scrubDeltaSec } from '@/player/pan';
import { useBackgroundPlay } from '@/player/use-background-play';
import { usePictureInPicture } from '@/player/use-pip';
import { useAutoplayNext } from '@/player/use-autoplay-next';
import { usePlayerPrefs } from '@/player/use-player-prefs';
import {
  appliedSummary, decideEmbeddedSubtitle, matchTrack, resolveDisplayMode,
  resolveIntroSec, resolveRate, resolveShowKey, toTrackMemory,
} from '@/player/show-prefs';
import { useShowPrefs } from '@/player/use-show-prefs';
import { usePreviewStrip } from '@/player/use-preview-strip';
import { shouldAdvanceInPiP, shouldAutoplayNext, AUTOPLAY_COUNTDOWN_SEC } from '@/player/autoplay-next';
import { captureCreditsSec, creditsMarkSec, shouldNudgeCredits, shouldShowCreditsCard } from '@/player/credits';
import { badgeMinutes, fadeVolume, remainingSec, type SleepTimer } from '@/player/sleep-timer';
import { parseEpisode } from '@/library/parse-episode';
import { formatEpisodeLabel } from '@/library/episode-label';
import { getPlaylistItems } from '@/db/playlists-repo';
import { resolvePlaylistItems } from '@/playlists/resolve-items';
import { activeQueue, resolveQueueItems } from '@/player/queue';
import { getQueue } from '@/player/queue-store';
import { useLibraryData } from '@/library/library-provider';
import type { LibraryVideo } from '@/library/types';
import { useGroups } from '@/library/use-groups';
import { getExistingThumbnailUri } from '@/media/thumb-cache';
import { ControlsOverlay } from '@/components/player/controls-overlay';
import { PlayerGestures } from '@/components/player/player-gestures';
import { GestureIndicators } from '@/components/player/gesture-indicators';
import { PanIndicators } from '@/components/player/pan-indicators';
import { TopBar } from '@/components/player/top-bar';
import { CenterControls } from '@/components/player/center-controls';
import { BottomBar } from '@/components/player/bottom-bar';
import { ResumeSnackbar } from '@/components/player/resume-snackbar';
import { AudioNotice } from '@/components/player/audio-notice';
import { matchPlayableTrack } from '@/player/audio-support';
import { useAudioNotice } from '@/player/use-audio-notice';
import { TracksSheet } from '@/components/player/tracks-sheet';
import { LockOverlay } from '@/components/player/lock-overlay';
import { AutoplayCard } from '@/components/player/autoplay-card';
import { SleepSheet } from '@/components/player/sleep-sheet';
import { CreditsNudgeSnackbar, ShowSheet } from '@/components/player/show-sheet';
import { SkipIntroPill } from '@/components/player/skip-intro-pill';
import { PlayerToast } from '@/components/player/player-toast';
import { PlayerTransitionOverlay, usePlayerTransition } from '@/components/player/player-transition-stage';
import { ChromeButton } from '@/components/player/chrome-button';
import { SystemVolume } from '@/native/system-volume';
import { deviceLanguage, useSubtitles } from '@/subtitles/use-subtitles';
import { useSubtitleStyle } from '@/subtitles/use-subtitle-style';
import { EmbeddedSubtitleOverlay } from '@/components/player/embedded-subtitle-overlay';
import { PlaybackErrorCard } from '@/components/player/playback-error-card';
import { SubtitleOverlay } from '@/components/player/subtitle-overlay';
import { SubtitleDelayBar } from '@/components/player/subtitle-delay-bar';
import { SubtitleSearchSheet } from '@/components/player/subtitle-search-sheet';
import { MomentNoteSheet } from '@/components/player/moment-note-sheet';
import { MomentSnackbar } from '@/components/player/moment-snackbar';
import { MomentsStorageSheet } from '@/components/moments-storage-sheet';
import { useCaptureMoment, useMigrateMoments, useUpdateMomentNote } from '@/moments/use-capture-moment';
import { useEmbeddedCue } from '@/player/use-embedded-cue';
import { usePlaybackFailure } from '@/player/use-playback-failure';
import { useSwitchablePlayer } from '@/player/use-switchable-player';
import { momentsDirIsShared, invalidateMomentsDir } from '@/moments/storage';
import { getSetting, setSetting } from '@/db/settings-repo';
import { openAllFilesAccessSettings } from '@/subtitles/storage-access';
import type { Moment } from '@/moments/types';
import { GestureCoachCard } from '@/components/player/gesture-coach-card';
import { shouldShowPlayerCard } from '@/onboarding/coach';
import { SETTING_KEYS } from '@/onboarding/policy';
import { useCoachFlag } from '@/onboarding/use-coach-flag';
import { useOnboarding } from '@/onboarding/onboarding-provider';
import { useTheme } from '@/theme/theme-provider';

// Vertical-swipe sensitivity: a drag of ~(screen height / VERTICAL_GAIN) spans
// the full 0→1 brightness/volume range.
const VERTICAL_GAIN = 2;

// Minimum gap between A–B loop-back seeks (see checkAbLoop).
const AB_LOOP_SEEK_COOLDOWN_MS = 350;

interface PendingCreditsNudge {
  showKey: string;
  creditsSec: number;
  targetId: string;
}

export default function PlayerScreen() {
  const params = useLocalSearchParams<{
    videoId: string;
    uri: string;
    title: string;
    groupKey?: string;
    mode?: string;
    playlistId?: string;
    queueToken?: string;
    startMs?: string;
    external?: string;
  }>();
  const isExternal = params.external === '1';
  // Router's local search params decode percent escapes a second time. SAF
  // document IDs and file paths need their original URI encoding.
  const routeParams = useRoute().params as typeof params | undefined;
  const { videoId, uri, title } = (isExternal ? routeParams : undefined) ?? params;
  const { groupKey, mode, playlistId, queueToken, startMs } = params;
  const router = useRouter();

  const db = useSQLiteContext();

  // ── Coach mark: first-open-after-tour gesture card ──────────────────────
  const { status: onboardingStatus } = useOnboarding();
  const playerCoach = useCoachFlag(SETTING_KEYS.playerCoach);
  const showCoach =
    playerCoach.ready && shouldShowPlayerCard(playerCoach.dismissed, onboardingStatus === 'done');

  // ── Group / playlist ────────────────────────────────────────────────────
  const groupMode = mode === 'folder' ? 'folder' : 'name';
  const { groups } = useGroups(groupMode);
  const nameGroups = useGroups('name').groups;
  const showKey = useMemo(
    () => isExternal ? null : resolveShowKey(videoId, nameGroups),
    [isExternal, videoId, nameGroups],
  );
  const showTitle = nameGroups.find((g) => g.kind === 'name' && g.key === showKey)?.title ?? null;
  const showPrefs = useShowPrefs(showKey);
  const { loadedKey, patch: patchShow } = showPrefs;

  const group = groupKey
    ? groups.find((g) => g.key === groupKey) ?? null
    : null;

  const { videos } = useLibraryData();
  const canPersist = !isExternal || videos.some((video) => video.id === videoId);
  const canPersistRef = useRef(canPersist);
  canPersistRef.current = canPersist;
  const [playlistItems, setPlaylistItems] = useState<LibraryVideo[]>([]);

  useEffect(() => {
    if (!playlistId) {
      setPlaylistItems([]);
      return;
    }
    let cancelled = false;
    getPlaylistItems(db, playlistId)
      .then((rows) => {
        if (cancelled) return;
        const byId = new Map(videos.map((v) => [v.id, v]));
        setPlaylistItems(resolvePlaylistItems(rows, byId));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [db, playlistId, videos]);

  // Ad-hoc queue from a contextual-bar multi-selection: play exactly those
  // items and stop, instead of letting autoplay run on through the group. The
  // ids are stashed in memory and referenced by token (see queue-store); a
  // token the store no longer knows resolves to nothing and we fall through to
  // the groupKey queue, which is the pre-queue behaviour.
  const queueItems = useMemo(() => {
    if (!queueToken) return [];
    const ids = getQueue(queueToken);
    if (!ids) return [];
    return resolveQueueItems(ids, new Map(videos.map((v) => [v.id, v])));
  }, [queueToken, videos]);

  // One resolution for both the neighbors and whether prev/next chrome shows
  // at all — null means single-video playback, anything else means a queue.
  const queue = useMemo(
    () =>
      isExternal ? null : activeQueue(
        [queueItems, playlistId ? playlistItems : null, group?.items ?? null],
        videoId,
      ),
    [isExternal, queueItems, playlistId, playlistItems, group, videoId],
  );

  const { prev, next } = queue ?? { prev: null, next: null };

  // ── Video player ─────────────────────────────────────────────────────────
  // Source metadata feeds the system now-playing notification / MediaSession
  // (lock screen + quick-settings media controls). The artwork uses the
  // library's already-cached thumbnail when one exists, read via a ref and
  // frozen per uri so the source string never changes mid-playback — changing
  // it would recreate the player and reset playback (the useVideoPlayer
  // gotcha). Videos with no cached thumbnail yet fall back to no artwork.
  const videosRef = useRef(videos);
  videosRef.current = videos;
  const source = useMemo(() => {
    const artwork =
      videosRef.current.find((v) => v.id === videoId)?.thumbUri ??
      getExistingThumbnailUri(videoId) ??
      undefined;
    return {
      uri,
      metadata: { title: title ?? 'Video', artist: '53XY', ...(artwork ? { artwork } : {}) },
    };
    // Keyed on uri only: videoId/title change together with uri, and the cache
    // is read through a ref so a library refresh can't trigger a recreation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uri]);

  const { doubleTapSec, boostRate, rememberSpeed, skipIntroSec } = usePlayerPrefs();
  const introSec = resolveIntroSec(skipIntroSec, showPrefs.prefs);
  const { spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const [rate, setRate] = useState(1);
  const preShowRateRef = useRef<number | null>(null);
  const showRateAppliedRef = useRef(false);
  const { player, keepPlayerFor, switchingRef } = useSwitchablePlayer(source, (p) => {
    p.playbackRate = rememberSpeed ? rate : 1;
    p.timeUpdateEventInterval = 1;
    // Keep voices natural at >1× speed instead of chipmunk pitch.
    p.preservesPitch = true;
    // Show the now-playing notification + MediaSession controls (foreground,
    // background, and PiP) instead of an anonymous, bugged-looking session.
    // Requires the expo-video config plugin's supportsBackgroundPlayback, which
    // is already enabled in app.config.ts.
    p.showNowPlayingNotification = true;
  });

  // Embedded subtitle cues, kept in a ref rather than state — see the hook.
  const embeddedCueRef = useEmbeddedCue(player);
  const audioBoost = useAudioBoost(player);
  const failureReason = usePlaybackFailure(player, uri);

  const { backgroundPlay } = useBackgroundPlay();
  const { pictureInPicture } = usePictureInPicture();

  useEffect(() => {
    player.staysActiveInBackground = backgroundPlay;
  }, [player, backgroundPlay]);

  // ── UI state reflected from player ──────────────────────────────────────
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(playing);
  const [screenFocused, setScreenFocused] = useState(true);
  const [inPiP, setInPiP] = useState(false);
  // For the playToEnd listener, which binds once per player.
  const inPiPRef = useRef(false);
  const handlePictureInPicture = useCallback((on: boolean) => {
    inPiPRef.current = on;
    setInPiP(on);
  }, []);

  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      return () => {
        setScreenFocused(false);
      };
    }, []),
  );

  // Keep the screen awake only while actively playing — pausing or hitting the
  // sleep timer lets the device sleep normally.
  useEffect(() => {
    if (playing) {
      void activateKeepAwakeAsync('player');
    } else {
      void deactivateKeepAwake('player');
    }
    return () => {
      void deactivateKeepAwake('player');
    };
  }, [playing]);
  const [positionSec, setPositionSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [abLoop, setAbLoop] = useState<AbLoopState>({ kind: 'off' });
  const abLoopRef = useRef(abLoop);
  const [skipIntroDismissed, setSkipIntroDismissed] = useState(false);
  const chapters = useChapters(uri);
  const fileMarks = useMemo(() => chapterMarks(chapters, durationSec), [chapters, durationSec]);
  const introMark = resolveIntroMark(fileMarks.intro, showPrefs.prefs.introStartSec, introSec);
  const introAction = skipIntroAction(
    positionSec, durationSec, introMark.startSec, introMark.lengthSec, skipIntroDismissed,
  );
  const introMarked = introMarkFits(durationSec, introMark.startSec, introMark.lengthSec);

  // ── Tracks state ─────────────────────────────────────────────────────────
  const [subtitleTracks, setSubtitleTracks] = useState<SubtitleTrack[]>([]);
  const [audioTracks, setAudioTracks] = useState<AudioTrack[]>([]);
  const [activeSubtitle, setActiveSubtitle] = useState<SubtitleTrack | null>(null);
  const [activeAudio, setActiveAudio] = useState<AudioTrack | null>(null);
  const [tracksSheetVisible, setTracksSheetVisible] = useState(false);
  const [showSheetVisible, setShowSheetVisible] = useState(false);

  // ── External subtitles ───────────────────────────────────────────────────
  const subtitles = useSubtitles({
    player,
    videoId: canPersist ? videoId : undefined,
    videoUri: uri,
    embeddedActive: activeSubtitle !== null,
    suppressAutoLoad: showPrefs.loadedKey === showKey && showPrefs.prefs.subtitle === 'off',
    deferAutoLoad: showKey !== null && loadedKey !== showKey,
  });
  const [delayBarVisible, setDelayBarVisible] = useState(false);
  const [subtitleSearchVisible, setSubtitleSearchVisible] = useState(false);
  const openSubtitleSearch = useCallback(() => setSubtitleSearchVisible(true), []);
  const closeSubtitleSearch = useCallback(() => setSubtitleSearchVisible(false), []);
  const subtitleStyle = useSubtitleStyle();

  // ── Controls visibility (lifted from ControlsOverlay) ───────────────────
  const [controlsVisible, setControlsVisible] = useState(true);
  const restingSkipIntro = showRestingSkipIntro(introAction, introMarked, controlsVisible);
  // Ref mirror so gesture callbacks (closed over at creation) always read the
  // latest value without needing to be recreated on every visibility change.
  const controlsVisibleRef = useRef(true);

  // ── Lock state ───────────────────────────────────────────────────────────
  const [locked, setLocked] = useState(false);

  // ── Gesture indicator state ──────────────────────────────────────────────
  const [boostActive, setBoostActive] = useState(false);
  const [seekFlash, setSeekFlash] = useState<
    | { kind: 'left' | 'right'; nonce: number }
    | { kind: 'center'; glyph: '▶' | '⏸' | '↻'; nonce: number }
    | null
  >(null);

  // ── Zoom / display-mode state ────────────────────────────────────────────
  const screen = useWindowDimensions();
  const [stageSize, setStageSize] = useState<{ width: number; height: number } | null>(null);
  const pixelRatio = PixelRatio.get();
  const [zoomState, setZoomState] = useState<ZoomState>({ kind: 'mode', mode: 'fit' });
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [zoomHud, setZoomHud] = useState<
    { kind: 'percent'; percent: number } | { kind: 'label'; label: string } | null
  >(null);
  const zoomHudTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinchActiveRef = useRef(false);
  // Tracks the mode previewed by the current pinch (null = free/no snap zone),
  // so we can fire a haptic tick only on ENTRY into a snap zone — not on every
  // update while already inside one, and not when leaving to free.
  const pinchSnapZoneRef = useRef<DisplayMode | null>(null);
  const zoomScale = useSharedValue(1);
  const zoomMaxScale = useSharedValue(4);

  const displayMode: DisplayMode = zoomState.kind === 'mode' ? zoomState.mode : 'fit';

  // ── Pan gesture HUD state ────────────────────────────────────────────────
  const [levelHud, setLevelHud] = useState<{ kind: 'brightness' | 'volume'; level: number } | null>(null);
  const [scrubHud, setScrubHud] = useState<{ targetSec: number; deltaSec: number } | null>(null);

  // Saved screen brightness (restored on unmount only if the user actually
  // adjusted brightness) and current brightness tracking.
  const originalBrightnessRef = useRef<number | null>(null);
  const brightnessRef = useRef<number>(1);
  const userAdjustedBrightnessRef = useRef<boolean>(false);
  // Per-drag axis lock and starting values
  const panRef = useRef<{
    axis: 'horizontal' | 'vertical' | null;
    half: 'left' | 'right';
    brightnessStart: number;
    volumeStart: number;
    scrubBaseSec: number;
  }>({ axis: null, half: 'left', brightnessStart: 1, volumeStart: 1, scrubBaseSec: 0 });
  // Committed scrub target — updated in handlePanMove, read in handlePanEnd to avoid stale closure
  const scrubTargetRef = useRef<number>(0);

  // Saved playback rate before a boost, so we can restore it on release
  const boostPrevRateRef = useRef<number>(1);
  // Guards handleBoostEnd against firing when no boost was ever started
  const boostingRef = useRef<boolean>(false);

  // ── Orientation state ────────────────────────────────────────────────────
  // True when the user has manually locked orientation (to whatever it was);
  // false means auto-rotate (follow the sensor).
  const [orientationLocked, setOrientationLocked] = useState(false);
  // Bumped on every orientation transition (sensor rotate AND the lock button).
  // Used as a `key` to remount the gesture subtree: RNGH's recognizers wedge
  // after a setRequestedOrientation / config change — raw touches still arrive
  // (onTouchesDown fires) but no gesture ever activates. Rebuilding the
  // GestureDetector re-attaches fresh handlers so recognition resumes.
  const [gestureGen, setGestureGen] = useState(0);
  const bumpGestureGen = useCallback(() => setGestureGen((g) => g + 1), []);

  // ── Resume snackbar state ────────────────────────────────────────────────
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const [creditsNudge, setCreditsNudge] = useState<PendingCreditsNudge | null>(null);
  // A playlist can continue into a different show. Save to the episode's source show.
  const previousShowKey = creditsNudge && creditsNudge.showKey !== showKey ? creditsNudge.showKey : null;
  const previousShowPrefs = useShowPrefs(previousShowKey);
  const nudgePrefs = previousShowKey === null ? showPrefs : previousShowPrefs;
  const [resumePositionSec, setResumePositionSec] = useState(0);
  const [resumeCheckedPlayer, setResumeCheckedPlayer] = useState<VideoPlayer | null>(null);

  // ── Binge state: autoplay-next countdown + sleep timer + toast ──────────
  const { autoplayNext } = useAutoplayNext();
  const [autoplayCountdown, setAutoplayCountdown] = useState<number | null>(null);
  const countdownSourceRef = useRef<'end' | 'credits' | null>(null);
  const creditsCancelledRef = useRef(false);
  const openedPastMarkRef = useRef(false);
  // Duration and show preferences may arrive after the initial seek.
  const openingSeekSecRef = useRef<number | null>(null);
  // Set when a resume rewind lands before the saved position; while playback
  // is still inside that stretch, progress writes keep the saved position.
  const resumeGapRef = useRef<ResumeGap | null>(null);
  const creditsSecRef = useRef<number | null>(null);
  creditsSecRef.current = showKey !== null && loadedKey === showKey ? showPrefs.prefs.creditsSec : null;
  // An episode's own credits chapter beats the show's mark. Only shows go on
  // to a next episode from their credits, so a film's are left alone.
  const episodeChaptersRef = useRef<Chapter[]>([]);
  episodeChaptersRef.current = showKey !== null ? chapters : [];
  const [sleepTimer, setSleepTimer] = useState<SleepTimer | null>(null);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);
  const [sleepSheetVisible, setSleepSheetVisible] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [savedMoment, setSavedMoment] = useState<Moment | null>(null);
  const [noteSheetFor, setNoteSheetFor] = useState<Moment | null>(null);
  const [showStorageSheet, setShowStorageSheet] = useState(false);
  const anySheetOpen =
    tracksSheetVisible ||
    showSheetVisible ||
    sleepSheetVisible ||
    noteSheetFor !== null ||
    subtitleSearchVisible ||
    showStorageSheet;
  const anySheetOpenRef = useRef(anySheetOpen);
  anySheetOpenRef.current = anySheetOpen;
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Ref mirrors so the playToEnd listener binds once per player yet always
  // reads current values (same pattern as controlsVisibleRef).
  const autoplayEnabledRef = useRef(true);
  const nextRef = useRef<LibraryVideo | null>(null);
  const sleepTimerRef = useRef<SleepTimer | null>(null);
  const sleepTickRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    autoplayEnabledRef.current = autoplayNext;
  }, [autoplayNext]);
  useEffect(() => {
    nextRef.current = next;
  }, [next]);
  useEffect(() => {
    sleepTimerRef.current = sleepTimer;
  }, [sleepTimer]);

  const lastWriteRef = useRef<number>(0);
  // Tracks the active video id so progress always writes under the current
  // video. Kept in sync by the resume effect below.
  const currentVideoIdRef = useRef<string>(videoId);
  const skipFlushForRef = useRef<string | null>(null);
  // The video whose saved position has been looked up. Until then the cached
  // position is a placeholder 0, and storing it would wipe the real one: a
  // quick in-and-out used to restart the video from the beginning.
  const progressReadyForRef = useRef<string | null>(null);
  // Latest position/duration (seconds), cached from timeUpdate/seek so a flush
  // never has to read the player — which may already be released on unmount.
  const lastPositionSecRef = useRef<number>(0);
  const lastDurationSecRef = useRef<number>(0);
  // Set to a videoId right after its `startMs` has been applied below, then
  // consumed (reset to null) on the very next run of the resume effect —
  // which is the echo caused by that same branch clearing `startMs` via
  // `router.setParams`. `startMs` is a dependency of that effect, so clearing
  // it re-fires the effect; without this guard the echo run sees `startMs`
  // as '', falls straight into the saved-progress branch, and immediately
  // reverts the video to its old resume point with a "Resumed at …"
  // snackbar — defeating the whole feature. Do not "simplify" this away.
  const honoredStartForRef = useRef<string | null>(null);

  // ── Flush progress for the currently active video id ────────────────────
  // Reads cached values (not the player) so it is safe to call from unmount
  // cleanup after expo-video has released the shared player object.
  const flushProgress = useCallback(() => {
    if (!canPersistRef.current || skipFlushForRef.current === currentVideoIdRef.current) return;
    if (progressReadyForRef.current !== currentVideoIdRef.current) return;
    // Still 0: nothing has loaded, or it never will. There is no progress to
    // save, and a row without a length would reset the saved percentage.
    if (lastDurationSecRef.current === 0) return;
    const positionMs = positionToStoreSec(lastPositionSecRef.current, resumeGapRef.current) * 1000;
    const durationMs = lastDurationSecRef.current > 0 ? lastDurationSecRef.current * 1000 : null;
    upsertProgress(
      db,
      currentVideoIdRef.current,
      buildProgress(positionMs, durationMs, Date.now()),
    ).catch(() => {});
    lastWriteRef.current = Date.now();
  }, [db]);

  useEffect(() => {
    countdownSourceRef.current = null;
    creditsCancelledRef.current = false;
    openedPastMarkRef.current = false;
    openingSeekSecRef.current = null;
    resumeGapRef.current = null;
    setAutoplayCountdown(null);
  }, [videoId]);

  // ── Resume + start playback whenever the player is (re)created ──────────
  // expo-video recreates the player whenever `uri` changes (i.e. on every
  // prev/next switch), so keying on [player, videoId] re-runs resume against
  // the new player; the subscription effects below likewise re-bind to it. In
  // picture-in-picture the player stays and only videoId changes.
  useEffect(() => {
    // Echo run from this same effect clearing `startMs` a moment ago (see the
    // guard's declaration above) — this video already got its position from
    // a moment, there is nothing left to do, and consuming the flag here
    // lets a later, genuine revisit to this same video (e.g. next then prev
    // within the same screen) resume normally instead of being suppressed.
    if (honoredStartForRef.current === videoId) {
      honoredStartForRef.current = null;
      return;
    }

    if (currentVideoIdRef.current !== videoId) skipFlushForRef.current = null;
    currentVideoIdRef.current = videoId;
    // Reset cached position/duration for the new player so a quick exit before
    // the first timeUpdate doesn't flush stale values under the new video id.
    lastPositionSecRef.current = 0;
    lastDurationSecRef.current = 0;
    progressReadyForRef.current = null;
    setResumeCheckedPlayer(null);

    // Start playback immediately — do NOT wait on the DB. Gating play() behind
    // getProgressMap (serialized on the SQLite connection) was the main cause of
    // the multi-second black screen before playback began.
    player.play();

    // A moment asked for one specific position. It beats the saved resume
    // point, and the resume snackbar must stay hidden — telling the user they
    // were "resumed" somewhere they did not ask for is a lie, and its Restart
    // action would throw away the position they came here for.
    const startAtMs = startMs ? Number(startMs) : NaN;
    // 0 is a legitimate captured position (a moment saved at the very start of
    // the video) — only the param's absence, already funneled to NaN above,
    // should fall through to the saved-resume branch below.
    if (Number.isFinite(startAtMs) && startAtMs >= 0) {
      ignoreIfReleased(() => {
        player.currentTime = startAtMs / 1000;
      }, 'startMs');
      openingSeekSecRef.current = startAtMs / 1000;
      lastPositionSecRef.current = startAtMs / 1000;
      resumeGapRef.current = null;
      progressReadyForRef.current = videoId;
      setResumeCheckedPlayer(player);
      honoredStartForRef.current = videoId;
      router.setParams({ startMs: '' });
      return;
    }

    if (!canPersistRef.current) {
      progressReadyForRef.current = videoId;
      setResumeCheckedPlayer(player);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [saved, resumeRewind] = await Promise.all([
          getProgressForVideo(db, videoId),
          readResumeRewind(db),
        ]);
        if (cancelled) return;
        if (saved && shouldResume(saved.positionMs, saved.percent)) {
          const targetMs = resumeTargetMs(saved.positionMs, Date.now() - saved.lastPlayedAt, resumeRewind);
          const targetSec = targetMs / 1000;
          const savedSec = saved.positionMs / 1000;
          ignoreIfReleased(() => {
            player.currentTime = targetSec;
          }, 'resume');
          // The saved position, not the rewound target: a video saved past its
          // credits mark must keep the "opened past the mark" protection even
          // when the rewind lands before the mark.
          openingSeekSecRef.current = savedSec;
          lastPositionSecRef.current = targetSec;
          resumeGapRef.current = targetSec < savedSec ? { fromSec: targetSec, savedSec } : null;
          setResumePositionSec(targetSec);
          setSnackbarVisible(true);
        }
      } catch {
        // Progress lookup failed — playback already started; nothing to resume.
      } finally {
        if (!cancelled) {
          progressReadyForRef.current = videoId;
          setResumeCheckedPlayer(player);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [player, videoId, db, startMs, router]);

  // Natural video size: library scan dims as fallback, corrected by sourceLoad
  // (availableVideoTracks[0].size, in px) once the container is parsed.
  useEffect(() => {
    const v = videosRef.current.find((vv) => vv.id === videoId);
    setNaturalSize(v?.width && v?.height ? { width: v.width, height: v.height } : null);
    const sub = player.addListener('sourceLoad', (payload) => {
      const size = payload.availableVideoTracks?.[0]?.size;
      if (size?.width && size?.height) {
        setNaturalSize({ width: size.width, height: size.height });
      }
    });
    return () => sub.remove();
  }, [player, videoId]);

  const userSetZoomRef = useRef(false);
  useEffect(() => {
    userSetZoomRef.current = false;
    setZoomState({ kind: 'mode', mode: 'fit' });
  }, [db, videoId]);

  // Restore once the active show's fallback is available.
  useEffect(() => {
    if (!canPersistRef.current || loadedKey !== showKey) return;
    let cancelled = false;
    getDisplayMode(db, videoId)
      .then((videoMode) => {
        if (cancelled || (showKey !== null && userSetZoomRef.current)) return;
        const mode = resolveDisplayMode(videoMode, showPrefs.prefs);
        if (isDisplayMode(mode)) setZoomState({ kind: 'mode', mode });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // Capture the prefs at restore time. Optimistic UI writes already updated zoom.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, videoId, showKey, loadedKey]);

  // Saved moments for this video: drawn as ticks on the seekbar, surfaced in
  // the scrub preview bubble, and navigable via prev/next moment pills.
  const [videoMoments, setVideoMoments] = useState<Moment[]>([]);
  useEffect(() => {
    if (!canPersistRef.current) {
      setVideoMoments([]);
      return;
    }
    let cancelled = false;
    setVideoMoments([]);
    getMomentsForVideo(db, videoId)
      .then((rows) => {
        if (!cancelled) setVideoMoments(rows);
      })
      .catch((e) => console.warn('[moments] failed to load seekbar markers:', e));
    return () => {
      cancelled = true;
    };
  }, [db, videoId]);

  const seekbarMarkers = useMemo(
    () => markerFractions(videoMoments.map((m) => m.positionMs), durationSec * 1000),
    [videoMoments, durationSec],
  );

  const momentNoteFor = useCallback(
    (sec: number): string | null => {
      const m = nearestMomentForScrub(videoMoments, sec, lastDurationSecRef.current);
      if (!m) return null;
      return m.note?.trim() ? m.note : m.title;
    },
    [videoMoments],
  );

  // Drive the resting scale. Re-runs on rotation and when naturalSize arrives
  // (e.g. persisted crop applied before sourceLoad). Never during a pinch.
  useEffect(() => {
    if (pinchActiveRef.current) return;
    const target = restingScale(zoomState, screen, naturalSize, pixelRatio);
    zoomScale.value = withTiming(target, { duration: 180 });
  }, [zoomState, naturalSize, screen.width, screen.height, pixelRatio, zoomScale]);

  // Pinch ceiling tracks geometry so Crop/100% stay finger-reachable.
  useEffect(() => {
    zoomMaxScale.value = maxPinchScale(screen, naturalSize, pixelRatio);
  }, [screen.width, screen.height, naturalSize, pixelRatio, zoomMaxScale]);

  // ExoPlayer seeks are async: `currentTime` can still read past B for a few
  // ticks after we seek back to A, so without a cooldown the 150ms poll and
  // timeUpdate would each issue another seek. The end-of-media path bypasses
  // it (it must always loop).
  const lastLoopSeekAtRef = useRef(0);
  const checkAbLoop = useCallback((ended = false) => {
    const loop = abLoopRef.current;
    if (loop.kind !== 'active' || AppState.currentState !== 'active') return false;
    if (!ended && Date.now() - lastLoopSeekAtRef.current < AB_LOOP_SEEK_COOLDOWN_MS) return false;

    let looped = false;
    ignoreIfReleased(() => {
      // Paused (e.g. user scrubbed past B while paused): don't fight them.
      if (!ended && !player.playing) return;
      const target = loopBackTarget(loop, ended ? player.duration : player.currentTime);
      if (target === null) return;
      player.currentTime = target;
      lastLoopSeekAtRef.current = Date.now();
      setPositionSec(target);
      lastPositionSecRef.current = target;
      looped = true;
      if (ended) player.play();
    }, 'checkAbLoop');
    return looped;
  }, [player]);

  useEffect(() => {
    if (abLoop.kind !== 'active') return;
    const timer = setInterval(() => checkAbLoop(), 150);
    return () => clearInterval(timer);
  }, [abLoop.kind, checkAbLoop]);

  // ── "What did they say?" (replay the last line with subtitles) ──────────
  // The state machine lives in a ref (read by the timeUpdate listener without
  // re-subscribing); replayLineActive only drives the button tint. The
  // temporary subtitle switch never goes through onUserSelectSubtitle /
  // onUserPickExternal or the hook's persisting loaders, so nothing about it
  // is saved — not per video, not to show memory.
  const replayRef = useRef<ReplayState>(REPLAY_IDLE);
  const [replayLineActive, setReplayLineActive] = useState(false);
  const noSubtitlesToastForRef = useRef<string | null>(null);
  const { clearTemporary: clearTemporarySubtitle } = subtitles;

  const disableReplaySource = useCallback(
    (source: ReplaySource) => {
      if (source.kind === 'embedded') {
        ignoreIfReleased(() => {
          // Only the track the button turned on: anything else showing now
          // was put there by someone else and is not ours to turn off.
          if (player.subtitleTrack?.id === source.trackId) player.subtitleTrack = null;
        }, 'replayLineOff');
      } else {
        clearTemporarySubtitle();
      }
    },
    [player, clearTemporarySubtitle],
  );
  const disableReplaySourceRef = useRef(disableReplaySource);
  useEffect(() => {
    disableReplaySourceRef.current = disableReplaySource;
  }, [disableReplaySource]);

  const endReplayLine = useCallback(
    (reason: 'user-subtitle' | 'seek' | 'video-change') => {
      if (replayRef.current.kind === 'idle') return;
      const { state, disable } = endReplay(replayRef.current, reason);
      replayRef.current = state;
      setReplayLineActive(false);
      if (disable) disableReplaySourceRef.current(disable);
    },
    [],
  );

  // A new video (or leaving the screen) ends the temporary subtitles. The
  // cleanup closes over the outgoing player, so the embedded turn-off lands on
  // the player that showed it (a no-op once released); the external one is a
  // no-op once the hook's per-video reset has started a new load sequence.
  useEffect(() => () => endReplayLine('video-change'), [videoId, player, endReplayLine]);

  // timeUpdate subscription: throttled progress writes + position sync
  useEffect(() => {
    const subscription = player.addListener(
      'timeUpdate',
      (payload: TimeUpdateEventPayload) => {
        // JS timers stop while the app is off screen; this event doesn't.
        if (AppState.currentState !== 'active') sleepTickRef.current?.();
        // Still the old file's clock: its end would mark the new video watched.
        if (switchingRef.current) return;
        if (skipFlushForRef.current === currentVideoIdRef.current) return;
        if (loopBackTarget(abLoopRef.current, payload.currentTime) !== null && checkAbLoop()) return;
        setPositionSec(payload.currentTime);
        lastPositionSecRef.current = payload.currentTime;
        if (resumeGapRef.current && payload.currentTime >= resumeGapRef.current.savedSec) {
          resumeGapRef.current = null;
        }
        const replayTick = tickReplay(replayRef.current, payload.currentTime);
        if (replayTick.disable) {
          replayRef.current = replayTick.state;
          setReplayLineActive(false);
          disableReplaySourceRef.current(replayTick.disable);
        }
        if (player.duration) {
          setDurationSec(player.duration);
          lastDurationSecRef.current = player.duration;
        }

        const duration = lastDurationSecRef.current;
        const fileCreditsSec = chapterMarks(episodeChaptersRef.current, duration).creditsStartSec;
        const creditsSec = fileCreditsSec !== null ? duration - fileCreditsSec : creditsSecRef.current;
        const mark = creditsMarkSec(duration, creditsSec);
        const openingSeek = openingSeekSecRef.current;
        if (mark !== null && openingSeek !== null && openingSeek >= mark) {
          openedPastMarkRef.current = true;
        }
        const showCreditsCard = shouldShowCreditsCard({
          positionSec: payload.currentTime,
          durationSec: duration,
          creditsSec,
          hasNext: nextRef.current !== null,
          autoplayEnabled: autoplayEnabledRef.current,
          sleepAtEndArmed: sleepTimerRef.current?.kind === 'endOfVideo',
          appActive: AppState.currentState === 'active',
          playing: playingRef.current,
          sheetOpen: anySheetOpenRef.current,
          abLoopActive: abLoopRef.current.kind === 'active',
          cancelled: creditsCancelledRef.current,
          openedPastMark: openedPastMarkRef.current,
        });
        if (countdownSourceRef.current === 'credits' && !showCreditsCard) {
          countdownSourceRef.current = null;
          setAutoplayCountdown(null);
        } else if (countdownSourceRef.current === null && resumeCheckedPlayer === player && showCreditsCard) {
          countdownSourceRef.current = 'credits';
          setAutoplayCountdown(AUTOPLAY_COUNTDOWN_SEC);
        }

        if (!player.playing || !canPersistRef.current) return;
        if (progressReadyForRef.current !== currentVideoIdRef.current) return;
        const nowMs = Date.now();
        if (shouldWrite(lastWriteRef.current, nowMs)) {
          const positionMs = positionToStoreSec(payload.currentTime, resumeGapRef.current) * 1000;
          const durationMs = player.duration ? player.duration * 1000 : null;
          upsertProgress(
            db,
            currentVideoIdRef.current,
            buildProgress(positionMs, durationMs, nowMs),
          ).catch(() => {});
          lastWriteRef.current = nowMs;
        }
      },
    );

    return () => {
      subscription.remove();
    };
  }, [player, db, checkAbLoop, resumeCheckedPlayer, switchingRef]);

  // playingChange: flush on pause + sync playing state
  useEffect(() => {
    const subscription = player.addListener('playingChange', (payload) => {
      playingRef.current = payload.isPlaying;
      setPlaying(payload.isPlaying);
      if (payload.isPlaying) {
        // Any resume (replay tap, seek-back) invalidates a pending autoplay
        // countdown — the video is no longer "ended".
        if (countdownSourceRef.current !== 'credits') {
          countdownSourceRef.current = null;
          setAutoplayCountdown(null);
        }
      } else {
        if (countdownSourceRef.current === 'credits') {
          countdownSourceRef.current = null;
          setAutoplayCountdown(null);
        }
        flushProgress();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [player, flushProgress]);

  // ── Toast (transient one-liner in the snackbar position) ─────────────────
  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(message);
    toastTimerRef.current = setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
  }, []);

  // ── Unsupported-audio notice ─────────────────────────────────────────────
  // Decided once per opened video (see useAudioNotice). Runs only when the
  // track list, the playing track or the video changes — never per timeUpdate.
  const readPlayingAudioId = useCallback(() => {
    let id: string | null | undefined;
    ignoreIfReleased(() => {
      id = player.audioTrack?.id;
    }, 'audioNoticePlaying');
    return id;
  }, [player]);
  const audioNoticeState = useAudioNotice({
    audioTracks,
    activeAudioId: activeAudio?.id ?? null,
    videoId,
    getPlayingId: readPlayingAudioId,
  });
  const { pendingToast: pendingAudioToast, clearPendingToast: clearPendingAudioToast } = audioNoticeState;
  // The fallback toast shares the resume snackbar's slot and the one-at-a-time
  // toast: show it only once the resume check is done, the snackbar is gone
  // and no other toast is up.
  useEffect(() => {
    if (pendingAudioToast === null || resumeCheckedPlayer !== player || snackbarVisible || toast !== null) return;
    showToast(pendingAudioToast);
    clearPendingAudioToast();
  }, [pendingAudioToast, clearPendingAudioToast, resumeCheckedPlayer, player, snackbarVisible, toast, showToast]);

  // Surface external-subtitle loader errors (e.g. "Could not read Movie.srt")
  // through the same toast the rest of the player uses. Routed through
  // showToast (not a bare setToast) so it arms the same 3s clear timer as
  // every other toast call site — otherwise the message would sit on screen
  // until an unrelated toast happened to overwrite it.
  useEffect(() => {
    if (subtitles.error) showToast(subtitles.error);
  }, [subtitles.error, showToast]);

  // ── Moment capture: bookmark button + note sheet ──────────────────────────
  const captureMoment = useCaptureMoment();
  const updateMomentNote = useUpdateMomentNote();
  const migrateMoments = useMigrateMoments();

  // The live clock, not the cached position: that one is up to a second old,
  // enough to save a different shot from the one on screen. The cache is only
  // the fallback for a player released under us, where reading throws.
  //
  // `exact: true` decodes forward from the preceding keyframe and can take
  // seconds on a large 4K HEVC file. captureInFlightRef guards against a
  // second tap starting a near-duplicate moment and a second concurrent
  // MediaMetadataRetriever alongside the playback decoder.
  const captureInFlightRef = useRef(false);
  const handleCaptureMoment = useCallback(async () => {
    if (isExternal || captureInFlightRef.current) return;
    const video = videosRef.current.find((v) => v.id === videoId);
    if (!video) return;

    captureInFlightRef.current = true;
    let positionNowSec = lastPositionSecRef.current;
    ignoreIfReleased(() => {
      if (Number.isFinite(player.currentTime)) positionNowSec = player.currentTime;
    }, 'captureMoment');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const moment = await captureMoment({
        video: {
          id: video.id,
          uri: video.uri,
          filename: video.filename,
          folder: video.folder,
          durationMs: video.durationMs,
        },
        positionMs: Math.round(positionNowSec * 1000),
        // External sidecar cues come from our own parser; embedded cues come
        // from ExoPlayer via the patched subtitleCueChange event. Only one can
        // be active at a time, so first non-empty wins.
        note: subtitles.activeText || embeddedCueRef.current,
      });
      if (currentVideoIdRef.current !== video.id) return;
      setVideoMoments((prev) => [...prev, moment]);
      setSavedMoment(moment);

      // Nag at most once, and only when the capture actually landed in the
      // fallback directory — a user with shared storage already working has
      // nothing to fix.
      if (!momentsDirIsShared()) {
        try {
          const shown = await getSetting(db, 'moments.storagePromptShown');
          if (currentVideoIdRef.current !== video.id) return;
          if (shown !== '1') {
            setShowStorageSheet(true);
            await setSetting(db, 'moments.storagePromptShown', '1');
          }
        } catch (error) {
          console.warn('[moments] storage prompt check failed:', error);
        }
      }
    } catch (error) {
      console.warn('[moments] failed to capture moment:', error);
      showToast('Could not save moment');
    } finally {
      captureInFlightRef.current = false;
    }
  }, [isExternal, captureMoment, videoId, player, subtitles.activeText, showToast, db]);

  const handleSaveNote = useCallback(
    (note: string) => {
      if (!noteSheetFor) return;
      const { id } = noteSheetFor;
      const trimmed = note.trim();
      setVideoMoments((prev) =>
        prev.map((m) => (m.id === id ? { ...m, note: trimmed || null } : m)),
      );
      void updateMomentNote(id, note).catch(() => showToast('Could not save note'));
    },
    [noteSheetFor, updateMomentNote, showToast],
  );

  // Typing a note while the video plays means missing the next scene. Pause on
  // open and resume on close, but only if it was actually playing — reopening
  // the sheet on a paused video must not start playback.
  //
  // `playing` is read through a ref and NOT listed as a dependency, which is
  // load-bearing. player.pause() flips `playing` to false; if it were a
  // dependency, that flip would re-run the effect, fire the cleanup, and call
  // player.play() again — resuming the video underneath the open sheet.
  const resumeAfterNoteRef = useRef(false);
  useEffect(() => {
    if (!noteSheetFor) return;
    resumeAfterNoteRef.current = playingRef.current;
    player.pause();
    return () => {
      // Guarded like the other gesture callbacks: the screen can unmount while
      // the note sheet is still open (back gesture, sleep timer firing), which
      // releases the player before this cleanup runs `player.play()`.
      if (resumeAfterNoteRef.current) {
        ignoreIfReleased(() => player.play(), 'resumeAfterNoteSheet');
      }
    };
  }, [noteSheetFor, player]);

  const resumeAfterSearchRef = useRef(false);
  useEffect(() => {
    if (!subtitleSearchVisible) return;
    resumeAfterSearchRef.current = playingRef.current;
    ignoreIfReleased(() => player.pause(), 'pauseForSubtitleSearch');
    return () => {
      if (resumeAfterSearchRef.current) {
        ignoreIfReleased(() => player.play(), 'resumeAfterSubtitleSearch');
      }
    };
  }, [subtitleSearchVisible, player]);

  // ── End of video: sleep timer, then A–B loop, then autoplay ───────────────
  const navigateRef = useRef(handleNavigateTo);
  useEffect(() => {
    navigateRef.current = handleNavigateTo;
  });
  useEffect(() => {
    const sub = player.addListener('playToEnd', () => {
      // Ends the replay-line subtitles like a seek: replaying from the end
      // never passes through handleUserSeek, so a turn-off point past the end
      // would otherwise leave them on.
      endReplayLine('seek');
      if (skipFlushForRef.current === currentVideoIdRef.current) return;
      if (sleepTimerRef.current?.kind === 'endOfVideo') {
        // Playback already stopped at the end; just disarm and report.
        setSleepTimer(null);
        showToast('Sleep timer paused playback');
        return;
      }
      // Picture-in-picture: on to the next one at once. No countdown, because JS
      // timers stop there, and no new player (see useSwitchablePlayer).
      if (inPiPRef.current) {
        const target = nextRef.current;
        if (target && shouldAdvanceInPiP({
          hasNext: true,
          enabled: autoplayEnabledRef.current,
          sleepTimer: sleepTimerRef.current,
          abLoopActive: abLoopRef.current.kind === 'active',
          nowMs: Date.now(),
        })) {
          navigateRef.current(target, { keepPlayer: true });
        }
        return;
      }
      // Backgrounded ends (background-audio mode) don't auto-advance: the card
      // would be invisible and the param-navigation would happen off-screen.
      if (AppState.currentState !== 'active' || checkAbLoop(true)) return;
      if (countdownSourceRef.current === 'credits') {
        countdownSourceRef.current = 'end';
        return;
      }
      if (shouldAutoplayNext(nextRef.current !== null, autoplayEnabledRef.current, false)) {
        countdownSourceRef.current = 'end';
        setAutoplayCountdown(AUTOPLAY_COUNTDOWN_SEC);
      }
    });
    return () => sub.remove();
  }, [player, showToast, checkAbLoop, endReplayLine]);

  // Tick the countdown once a second; advance when it reaches 0.
  useEffect(() => {
    if (autoplayCountdown === null) return;
    if (autoplayCountdown <= 0) {
      const target = nextRef.current;
      const source = countdownSourceRef.current;
      countdownSourceRef.current = null;
      setAutoplayCountdown(null);
      // Re-check everything that can change inside the last second, before the
      // next timeUpdate would have cleared the countdown.
      const canSkipCredits = AppState.currentState === 'active' &&
        sleepTimerRef.current?.kind !== 'endOfVideo' &&
        playingRef.current &&
        !anySheetOpenRef.current;
      if (target && (source === 'end' || (source === 'credits' && canSkipCredits))) {
        handleNavigateTo(target, { markCurrentPlayed: source === 'credits' });
      }
      return;
    }
    const t = setTimeout(
      () => setAutoplayCountdown((c) => (c === null ? null : c - 1)),
      1000,
    );
    return () => clearTimeout(t);
  }, [autoplayCountdown]);

  // ── Sleep timer tick: badge + last-10s fade + expiry pause ───────────────
  // A minutes timer survives next/prev switches (deps re-bind to the new
  // player and keep ticking); leaving the player screen drops it with state.
  useEffect(() => {
    if (sleepTimer?.kind !== 'minutes') {
      setSleepRemainingSec(null);
      // Undo a mid-fade cancel — fade is the only thing that touches volume.
      ignoreIfReleased(() => {
        player.volume = 1;
      }, 'sleepTimerReset');
      return;
    }
    const tick = () => {
      const rem = remainingSec(sleepTimer.endAtMs, Date.now());
      setSleepRemainingSec(rem);
      ignoreIfReleased(() => {
        player.volume = fadeVolume(rem);
        if (rem <= 0) {
          player.pause();
          player.volume = 1;
        }
      }, 'sleepTimerTick');
      if (rem <= 0) {
        setSleepTimer(null);
        showToast('Sleep timer paused playback');
      }
    };
    tick();
    const iv = setInterval(tick, 1000);
    // The interval stops while the app is off screen, so playback kept going past
    // the timer there. timeUpdate runs this instead.
    sleepTickRef.current = tick;
    return () => {
      clearInterval(iv);
      sleepTickRef.current = null;
    };
  }, [sleepTimer, player, showToast]);

  // Flush on AppState → background
  useEffect(() => {
    function handleAppStateChange(state: AppStateStatus) {
      if (state === 'background' || state === 'inactive') {
        flushProgress();
      }
    }

    const sub = AppState.addEventListener('change', handleAppStateChange);
    return () => {
      sub.remove();
    };
  }, [flushProgress]);

  // Flush on unmount
  useEffect(() => {
    return () => {
      flushProgress();
    };
  }, [flushProgress]);

  // ── Brightness save on mount / restore on unmount ────────────────────────
  useEffect(() => {
    let mounted = true;
    Brightness.getBrightnessAsync()
      .then((b) => {
        if (!mounted) return;
        originalBrightnessRef.current = b;
        if (b >= 0 && !userAdjustedBrightnessRef.current) {
          brightnessRef.current = b;
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
      if (!userAdjustedBrightnessRef.current) return;
      const orig = originalBrightnessRef.current;
      if (orig !== null && orig >= 0) {
        Brightness.setBrightnessAsync(orig).catch(() => {});
      } else {
        Brightness.restoreSystemBrightnessAsync().catch(() => {});
      }
    };
  }, []);

  // ── Track availability events ────────────────────────────────────────────
  const showKeyRef = useRef(showKey);
  showKeyRef.current = showKey;
  const subtitleRestoreStartedRef = useRef(false);
  const audioRestoreStartedRef = useRef(false);
  const userSelectedSubtitleRef = useRef(false);
  const userSelectedAudioRef = useRef(false);
  const appliedToastShownRef = useRef(false);
  const [appliedTracks, setAppliedTracks] = useState<{
    player: VideoPlayer;
    key: string;
    audioLabel: string | null;
    subtitle: string | null;
  } | null>(null);

  function onUserSelectSubtitle(track: SubtitleTrack | null, index: number) {
    endReplayLine('user-subtitle');
    userSelectedSubtitleRef.current = true;
    if (canPersist) {
      setEmbeddedSubtitleId(db, videoId, track?.id ?? EMBEDDED_SUBTITLE_OFF, Date.now(), true)
        .catch(() => {});
    }
    patchShow({ subtitle: track ? toTrackMemory(track, index) : 'off' });
  }

  function onUserSelectAudio(track: AudioTrack, index: number) {
    userSelectedAudioRef.current = true;
    patchShow({ audio: toTrackMemory(track, index) });
  }

  function onUserPickExternal() {
    endReplayLine('user-subtitle');
    userSelectedSubtitleRef.current = true;
    if (showPrefs.prefs.subtitle === 'off') patchShow({ subtitle: null });
  }

  useEffect(() => {
    // Next/prev recreates the player and starts a fresh restore. So does a new
    // video in the same player, hence videoId below.
    let cancelled = false;
    subtitleRestoreStartedRef.current = false;
    audioRestoreStartedRef.current = false;
    userSelectedSubtitleRef.current = false;
    userSelectedAudioRef.current = false;
    // undefined means the track restore is pending, null means no show value applied.
    let audioLabel: string | null | undefined;
    let subtitle: string | null | undefined;

    function publishAppliedTracks() {
      const key = showKeyRef.current;
      if (!cancelled && key && audioLabel !== undefined && subtitle !== undefined) {
        setAppliedTracks({ player, key, audioLabel, subtitle });
      }
    }

    const sourceSub = player.addListener('sourceLoad', (payload) => {
      // Expo does not emit an availability change for an empty track list.
      if (payload.availableAudioTracks?.length === 0) audioLabel = null;
      if (payload.availableSubtitleTracks?.length === 0) subtitle = null;
      publishAppliedTracks();
    });

    const sub1 = player.addListener('availableSubtitleTracksChange', (payload) => {
      const tracks = payload.availableSubtitleTracks;
      setSubtitleTracks(tracks);

      if (tracks.length === 0 || subtitleRestoreStartedRef.current) return;
      subtitleRestoreStartedRef.current = true;

      const key = showKeyRef.current;
      const id = currentVideoIdRef.current;
      Promise.all([
        canPersistRef.current ? getEmbeddedSubtitleChoice(db, id) : { id: null, userSet: false },
        key ? getShowPrefs(db, key) : EMPTY_SHOW_PREFS,
        canPersistRef.current ? getSubtitlePrefs(db, id) : { uri: null },
      ])
        .then(([videoChoice, prefs, externalPrefs]) => {
          if (cancelled || userSelectedSubtitleRef.current) return;
          const hasExternalFile = externalPrefs.uri !== null;
          const decision = decideEmbeddedSubtitle(tracks, videoChoice, prefs, hasExternalFile);
          const perVideoWins = videoChoice.userSet &&
            decideEmbeddedSubtitle(tracks, videoChoice, EMPTY_SHOW_PREFS).kind !== 'default';
          ignoreIfReleased(() => {
            if (decision.kind === 'off') {
              player.subtitleTrack = null;
              if (!hasExternalFile && !perVideoWins && prefs.subtitle === 'off') subtitle = 'off';
            } else {
              const track = decision.kind === 'track'
                ? tracks.find((item) => item.id === decision.id) ?? tracks[0]
                : tracks[0];
              player.subtitleTrack = track;
              if (!perVideoWins && prefs.subtitle && prefs.subtitle !== 'off' &&
                  track !== tracks[0] && matchTrack(tracks, prefs.subtitle) === track) {
                subtitle = track.label || track.language || track.name || null;
              }
            }
          }, 'restoreEmbeddedSubtitle');
        })
        .catch(() => {
          if (cancelled || userSelectedSubtitleRef.current) return;
          // DB error — still auto-select so the user sees subtitles.
          ignoreIfReleased(() => {
            player.subtitleTrack = tracks[0];
          }, 'restoreEmbeddedSubtitleFallback');
        })
        .finally(() => {
          subtitle ??= null;
          publishAppliedTracks();
        });
    });

    const sub2 = player.addListener('availableAudioTracksChange', (payload) => {
      const tracks = payload.availableAudioTracks;
      setAudioTracks(tracks);

      const key = showKeyRef.current;
      if (!key || tracks.length === 0 || audioRestoreStartedRef.current) return;
      audioRestoreStartedRef.current = true;

      getShowPrefs(db, key)
        .then((prefs) => {
          if (cancelled || userSelectedAudioRef.current || !prefs.audio) return;
          // Never an unplayable track (silence): a playable one in the
          // remembered language, else the player's own choice.
          const track = matchPlayableTrack(tracks, prefs.audio);
          if (!track) return;
          ignoreIfReleased(() => {
            const active = player.audioTrack;
            if (active && (track.id !== undefined
              ? active.id === track.id
              : active.language === track.language && active.name === track.name && active.label === track.label)) {
              return;
            }
            player.audioTrack = track;
            audioLabel = track.label || track.language || track.name || null;
          }, 'restoreAudio');
        })
        .catch(() => {})
        .finally(() => {
          audioLabel ??= null;
          publishAppliedTracks();
        });
    });
    const sub3 = player.addListener('subtitleTrackChange', (payload) => {
      setActiveSubtitle(payload.subtitleTrack);
    });
    const sub4 = player.addListener('audioTrackChange', (payload) => {
      setActiveAudio(payload.audioTrack);
    });

    return () => {
      cancelled = true;
      sourceSub.remove();
      sub1.remove();
      sub2.remove();
      sub3.remove();
      sub4.remove();
    };
  }, [player, db, videoId]);

  useEffect(() => {
    if (appliedToastShownRef.current || !showTitle || loadedKey !== showKey ||
        resumeCheckedPlayer !== player || snackbarVisible ||
        // Yield to the audio fallback toast so neither replaces the other.
        pendingAudioToast !== null || toast !== null ||
        appliedTracks?.player !== player || appliedTracks.key !== showKey) return;
    const summary = appliedSummary(showTitle, {
      rate: showRateAppliedRef.current && showPrefs.prefs.rate === rate ? rate : null,
      audioLabel: appliedTracks.audioLabel,
      subtitle: subtitles.active ? null : appliedTracks.subtitle,
    });
    if (!summary) return;
    appliedToastShownRef.current = true;
    showToast(summary);
  }, [
    appliedTracks, loadedKey, player, rate, resumeCheckedPlayer, showKey, showPrefs.prefs.rate,
    showTitle, showToast, snackbarVisible, subtitles.active, pendingAudioToast, toast,
  ]);

  // ── Orientation lifecycle ─────────────────────────────────────────────────
  useFocusEffect(
    useCallback(() => {
      // Follow the device sensor (auto-rotate) while the player is focused.
      void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.ALL);

      return () => {
        // Clear any in-player orientation lock and follow the device's natural
        // orientation (manifest default) when returning to the rest of the app.
        void ScreenOrientation.unlockAsync();
        setOrientationLocked(false);
      };
    }, []),
  );

  // ── Notice a storage-permission grant made while we were away ────────────
  useFocusEffect(
    useCallback(() => {
      // The user may have just returned from the system settings screen with
      // All files access newly granted. The cached directory is stale, so
      // re-probe; if moments can now reach shared storage, move the ones
      // already saved so a single install does not end up split across two
      // locations.
      if (momentsDirIsShared()) return;
      invalidateMomentsDir();
      if (!momentsDirIsShared()) return;
      void migrateMoments();
    }, [migrateMoments]),
  );

  // Rebuild the gesture subtree after every sensor-driven orientation change
  // (the lock-button case is handled in handleRotate, since locking to the same
  // orientation fires no change event).
  useEffect(() => {
    const sub = ScreenOrientation.addOrientationChangeListener(bumpGestureGen);
    return () => ScreenOrientation.removeOrientationChangeListener(sub);
  }, [bumpGestureGen]);

  // Same wedge, different trigger: a prev/next switch changes `uri`, which
  // recreates the expo-video player and attaches a FRESH native SurfaceView.
  // That new surface grabs Android's touch-delivery lock and wedges the gesture
  // recognizers exactly like an orientation change does (touches arrive, nothing
  // activates) — but nothing remounts the detector on this path, so it stayed
  // dead until backing out. Bump the gesture generation whenever the player
  // object changes to rebuild the GestureDetector. Skip the initial mount: the
  // first surface attaches cleanly, so only recreations need the remount.
  const firstPlayerRef = useRef(true);
  useEffect(() => {
    if (firstPlayerRef.current) {
      firstPlayerRef.current = false;
      return;
    }
    bumpGestureGen();
  }, [player, bumpGestureGen]);

  // Keep the ref in sync so gesture callbacks read current visibility without
  // needing to be recreated on every toggle.
  useEffect(() => {
    controlsVisibleRef.current = controlsVisible;
  }, [controlsVisible]);

  // ── Overlay handlers ────────────────────────────────────────────────────
  function handleTogglePlay() {
    ignoreIfReleased(() => {
      if (player.playing) {
        player.pause();
      } else {
        if (lastDurationSecRef.current > 0 && lastPositionSecRef.current >= lastDurationSecRef.current - 0.5) {
          player.currentTime = 0;
          setPositionSec(0);
          lastPositionSecRef.current = 0;
          resumeGapRef.current = null;
        }
        player.play();
      }
    }, 'handleTogglePlay');
  }

  const handleSeek = useCallback(
    (sec: number) => {
      ignoreIfReleased(() => {
        player.currentTime = sec;
        setPositionSec(sec);
        lastPositionSecRef.current = sec;
      }, 'handleSeek');
    },
    [player],
  );

  // Every seek the user asks for ends the replay-line subtitles. The button's
  // own rewind calls handleSeek directly, so it never lands here.
  const handleUserSeek = useCallback(
    (sec: number) => {
      endReplayLine('seek');
      resumeGapRef.current = null;
      handleSeek(sec);
    },
    [endReplayLine, handleSeek],
  );

  const handleJumpMoment = useCallback(
    (dir: 'prev' | 'next') => {
      const target = adjacentMoment(videoMoments, lastPositionSecRef.current, dir);
      if (target) {
        const sec = target.positionMs / 1000;
        handleUserSeek(sec);
        showToast(target.note ? target.note : `Moment · ${formatTime(sec)}`);
      } else {
        showToast(dir === 'next' ? 'No next moment' : 'No previous moment');
      }
    },
    [videoMoments, handleUserSeek, showToast],
  );

  const handlePrevMoment = useCallback(() => handleJumpMoment('prev'), [handleJumpMoment]);
  const handleNextMoment = useCallback(() => handleJumpMoment('next'), [handleJumpMoment]);

  function handleToggleAbLoop() {
    // Live position: lastPositionSecRef only updates on ~1Hz timeUpdate ticks,
    // so it can be up to a second stale when the user taps A or B.
    let position = lastPositionSecRef.current;
    ignoreIfReleased(() => {
      const live = player.currentTime;
      if (Number.isFinite(live)) position = live;
    }, 'handleToggleAbLoop');
    const next = advanceAbLoop(abLoopRef.current, position);
    abLoopRef.current = next;
    setAbLoop(next);

    if (next.kind === 'a-set') {
      showToast('Loop A set');
    } else if (next.kind === 'active') {
      countdownSourceRef.current = null;
      setAutoplayCountdown(null);
      showToast('Loop A–B active');
    } else {
      showToast('Loop cleared');
    }
  }

  function handleReplayLine() {
    // Live position, as for the A-B toggle: the cached one can be a second stale.
    let position = lastPositionSecRef.current;
    ignoreIfReleased(() => {
      const live = player.currentTime;
      if (Number.isFinite(live)) position = live;
    }, 'handleReplayLine');
    const subtitlesShowing =
      activeSubtitle !== null || subtitles.active !== null || subtitles.secondaryActive !== null;
    const source = pickReplaySource({
      // expo-video types `id` as optional; a track without one could not be
      // found again to turn on, so it is not offered.
      tracks: subtitleTracks.flatMap((track) =>
        track.id === undefined
          ? []
          : [{ id: track.id, language: track.language ?? null, name: track.name ?? null }],
      ),
      showSubtitle: showPrefs.prefs.subtitle,
      deviceLanguage: deviceLanguage(),
      sidecarUri: subtitles.autoPickUri,
    });
    const press = pressReplay(replayRef.current, { positionSec: position, subtitlesShowing, source });
    replayRef.current = press.state;
    setReplayLineActive(press.state.kind === 'active');
    // Not handleUserSeek: the button's own rewind must not end what it starts.
    handleSeek(press.seekToSec);

    const enable = press.enable;
    if (enable?.kind === 'embedded') {
      const track = subtitleTracks.find((item) => item.id === enable.trackId);
      ignoreIfReleased(() => {
        if (track) player.subtitleTrack = track;
      }, 'replayLineOn');
    } else if (enable?.kind === 'external') {
      void subtitles.showTemporary(enable.uri);
    }

    if (press.toast === 'on') {
      showToast('Subtitles on for this line');
    } else if (press.toast === 'none-available' && noSubtitlesToastForRef.current !== videoId) {
      noSubtitlesToastForRef.current = videoId;
      showToast('No subtitles for this video');
    }
  }

  function handleSkipIntro() {
    const action = skipIntroAction(
      lastPositionSecRef.current,
      lastDurationSecRef.current,
      introMark.startSec,
      introMark.lengthSec,
      skipIntroDismissed,
    );
    if (action === null) return;
    handleUserSeek(action.targetSec);
    setSkipIntroDismissed(true);
  }

  function handleCycleRate(newRate: number, preserveBoost = false) {
    ignoreIfReleased(() => {
      if (preserveBoost && boostingRef.current) {
        boostPrevRateRef.current = newRate;
      } else {
        player.playbackRate = newRate;
      }
      setRate(newRate);
    }, 'handleCycleRate');
  }

  useEffect(() => {
    if (loadedKey !== showKey) return;
    if (showKey !== null) {
      preShowRateRef.current ??= rate;
      handleCycleRate(resolveRate(showPrefs.prefs, preShowRateRef.current, rememberSpeed), true);
      showRateAppliedRef.current = rememberSpeed && (showRateAppliedRef.current || showPrefs.prefs.rate !== null);
    } else if (preShowRateRef.current !== null) {
      handleCycleRate(preShowRateRef.current, true);
      preShowRateRef.current = null;
      showRateAppliedRef.current = false;
    }
    // A new player for the same show starts at rate. User changes already update it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showKey, loadedKey, rememberSpeed]);

  function handleUserRate(newRate: number) {
    if (showKey !== null) preShowRateRef.current ??= rate;
    handleCycleRate(newRate);
    showRateAppliedRef.current = false;
    if (rememberSpeed) patchShow({ rate: newRate });
  }

  // ── Gesture handlers ─────────────────────────────────────────────────────
  const handleToggleControls = useCallback(() => {
    setControlsVisible((v) => !v);
  }, []);

  const handleDoubleTap = useCallback((x: number, w: number) => {
    const zone = tapZone(x, w);
    const action = doubleTapAction(zone, controlsVisibleRef.current);
    if (action === 'none') return;

    // Guarded: the tap resolves on the UI thread and hops to JS, so it can
    // arrive after a back-out has released the player.
    ignoreIfReleased(() => {
      if (action === 'toggle') {
        // Center third toggles play/pause; flash the action just taken.
        if (player.playing) {
          player.pause();
          setSeekFlash((prev) => ({ kind: 'center', glyph: '⏸', nonce: (prev?.nonce ?? 0) + 1 }));
        } else {
          const isEnded = lastDurationSecRef.current > 0 && lastPositionSecRef.current >= lastDurationSecRef.current - 0.5;
          if (isEnded) {
            player.currentTime = 0;
            setPositionSec(0);
            lastPositionSecRef.current = 0;
            resumeGapRef.current = null;
          }
          player.play();
          setSeekFlash((prev) => ({ kind: 'center', glyph: isEnded ? '↻' : '▶', nonce: (prev?.nonce ?? 0) + 1 }));
        }
        return;
      }
      const delta = zone === 'left' ? -doubleTapSec : doubleTapSec;
      const target = seekTarget(lastPositionSecRef.current, delta, lastDurationSecRef.current);
      endReplayLine('seek');
      resumeGapRef.current = null;
      player.currentTime = target;
      setPositionSec(target);
      lastPositionSecRef.current = target;
      setSeekFlash((prev) => ({ kind: zone === 'left' ? 'left' : 'right', nonce: (prev?.nonce ?? 0) + 1 }));
    }, 'handleDoubleTap');
  }, [player, doubleTapSec, endReplayLine]);

  const handleBoostStart = useCallback(() => {
    // The long-press matures on the UI thread 350ms after touch-down and then
    // hops to JS, so backing out mid-hold lands this on a released player.
    // Read the rate first and arm nothing until it succeeds: a boost armed
    // against a dead player would strand the boost badge and, worse, restore a
    // garbage rate onto whatever player comes next.
    ignoreIfReleased(() => {
      boostPrevRateRef.current = player.playbackRate;
      player.playbackRate = boostRate;
      boostingRef.current = true;
      setBoostActive(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }, 'handleBoostStart');
  }, [player, boostRate]);

  const handleBoostEnd = useCallback(() => {
    if (!boostingRef.current) return;
    boostingRef.current = false;
    // Clear the UI before touching the player: the restore below can fail, and
    // the boost badge should clear even if the player is gone.
    setBoostActive(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // A long-press can still be held when the player is released — the video
    // switches (uri change) or the screen is left mid-hold, and RNGH's
    // onFinalize → scheduleOnRN hop lands the callback after the release.
    // Restoring a rate on a dead player is a no-op worth swallowing; the
    // replacement player starts at its own rate anyway.
    ignoreIfReleased(() => {
      player.playbackRate = boostPrevRateRef.current;
    }, 'handleBoostEnd');
  }, [player]);

  const handleAutoHide = useCallback(() => setControlsVisible(false), []);
  // Stable for the same reason as handleAutoHide: the delay bar runs its own
  // idle timer, and an inline arrow here would hand it a new identity on every
  // timeUpdate render.
  const handleDelayBarClose = useCallback(() => setDelayBarVisible(false), []);

  // ── Zoom / display-mode handlers ─────────────────────────────────────────
  // A label flash auto-dismisses; live % (during a pinch) stays until replaced.
  const flashZoomLabel = useCallback((label: string) => {
    if (zoomHudTimerRef.current) clearTimeout(zoomHudTimerRef.current);
    setZoomHud({ kind: 'label', label });
    zoomHudTimerRef.current = setTimeout(() => setZoomHud(null), 800);
  }, []);

  useEffect(() => () => {
    if (zoomHudTimerRef.current) clearTimeout(zoomHudTimerRef.current);
  }, []);

  // Store explicit Fit for show episodes so it overrides the show preference.
  const persistDisplayMode = useCallback(
    (mode: DisplayMode) => {
      if (!canPersistRef.current) return;
      const storedMode = mode === 'fit' && showKeyRef.current === null ? null : mode;
      setDisplayMode(db, currentVideoIdRef.current, storedMode, Date.now()).catch(() => {});
    },
    [db],
  );

  const handlePinchStart = useCallback(() => {
    if (zoomHudTimerRef.current) {
      clearTimeout(zoomHudTimerRef.current);
      zoomHudTimerRef.current = null;
    }
    pinchActiveRef.current = true;
    pinchSnapZoneRef.current = null;
    // A pinch is a zoom, never a boost: kill a boost the long-press may have
    // started before the second finger landed.
    handleBoostEnd();
    // Stretch is non-uniform; pinching exits it to the uniform baseline first.
    setZoomState((s) =>
      s.kind === 'mode' && s.mode === 'stretch' ? { kind: 'free', scale: 1 } : s,
    );
  }, [handleBoostEnd]);

  const handlePinchUpdate = useCallback(
    (scale: number) => {
      // Preview exactly what release would snap to, so the HUD shows the same
      // target the user will actually land on (Crop/100%) instead of a raw
      // percentage they can't tell is inside the snap window.
      const preview = snapZoom(scale, screen, naturalSize, pixelRatio);
      const previewedMode = preview.kind === 'mode' ? preview.mode : null;
      if (previewedMode !== pinchSnapZoneRef.current && previewedMode !== null) {
        // Haptic tick on zone ENTRY only — not on every update inside the zone,
        // and not when leaving back to free.
        Haptics.selectionAsync();
      }
      pinchSnapZoneRef.current = previewedMode;

      if (preview.kind === 'mode') {
        setZoomHud({ kind: 'label', label: modeLabel(preview.mode) });
      } else {
        setZoomHud({ kind: 'percent', percent: Math.round(scale * 100) });
      }
    },
    [screen, naturalSize, pixelRatio],
  );

  const handlePinchEnd = useCallback(
    (scale: number) => {
      // onFinalize fires for failed (never-activated) pinches too — every
      // single-finger tap finalizes the pinch recognizer. Same guard pattern
      // as boostingRef for the long-press boost.
      if (!pinchActiveRef.current) return;
      pinchActiveRef.current = false;
      const snapped = snapZoom(scale, screen, naturalSize, pixelRatio);
      userSetZoomRef.current = true;
      setZoomState(snapped);
      if (snapped.kind === 'mode') {
        flashZoomLabel(modeLabel(snapped.mode));
        persistDisplayMode(snapped.mode);
        patchShow({ displayMode: snapped.mode });
      } else {
        setZoomHud(null);
      }
      // The apply-effect animates zoomScale to the snapped target.
    },
    [screen, naturalSize, pixelRatio, flashZoomLabel, persistDisplayMode, patchShow],
  );

  const handleCycleDisplayMode = useCallback(() => {
    const next = cycleMode(displayMode, naturalSize !== null);
    userSetZoomRef.current = true;
    setZoomState({ kind: 'mode', mode: next });
    flashZoomLabel(modeLabel(next));
    persistDisplayMode(next);
    patchShow({ displayMode: next });
  }, [displayMode, naturalSize, flashZoomLabel, persistDisplayMode, patchShow]);

  // ── Pan gesture handlers ─────────────────────────────────────────────────
  const handlePanStart = useCallback(() => {
    panRef.current = {
      axis: null,
      half: 'left',
      brightnessStart: brightnessRef.current,
      volumeStart: SystemVolume.getVolume(),
      scrubBaseSec: lastPositionSecRef.current,
    };
  }, [player]);

  const handlePanMove = useCallback(
    (x: number, translationX: number, translationY: number, width: number, height: number) => {
      const st = panRef.current;

      // Axis lock: wait for 8px threshold, then decide once
      if (st.axis === null) {
        if (Math.abs(translationX) < 8 && Math.abs(translationY) < 8) return;
        st.axis = panAxis(translationX, translationY);
        if (st.axis === 'vertical') {
          // start x = current x − translation
          st.half = panHalf(x - translationX, width);
        }
      }

      if (st.axis === 'horizontal') {
        const deltaSec = scrubDeltaSec(translationX, width, 120);
        const target = seekTarget(st.scrubBaseSec, deltaSec, lastDurationSecRef.current);
        scrubTargetRef.current = target;
        setScrubHud({ targetSec: target, deltaSec });
      } else {
        // vertical — VERTICAL_GAIN makes a ~half-screen drag span the full range
        const base = st.half === 'left' ? st.brightnessStart : st.volumeStart;
        const level = clamp01(base - (translationY / height) * VERTICAL_GAIN);
        if (st.half === 'left') {
          userAdjustedBrightnessRef.current = true;
          brightnessRef.current = level;
          Brightness.setBrightnessAsync(level).catch(() => {});
          setLevelHud({ kind: 'brightness', level });
        } else {
          // System media volume (Android AudioManager) — returns the actual
          // step-quantized level so the HUD reflects the true value.
          const actual = SystemVolume.setVolume(level);
          setLevelHud({ kind: 'volume', level: actual });
        }
      }
    },
    [player],
  );

  const handlePanEnd = useCallback((success: boolean) => {
    const axis = panRef.current.axis;
    panRef.current.axis = null;
    if (success && axis === 'horizontal') {
      const target = scrubTargetRef.current;
      endReplayLine('seek');
      resumeGapRef.current = null;
      // Guarded like the other gesture callbacks: lifting the finger as the
      // screen unmounts would otherwise seek a released player. The HUD teardown
      // below still runs — it must, guard or no guard.
      ignoreIfReleased(() => {
        player.currentTime = target;
        setPositionSec(target);
        lastPositionSecRef.current = target;
      }, 'handlePanEnd');
    }
    setScrubHud(null);
    setLevelHud(null);
  }, [player, endReplayLine]);

  // ── Rotate handler ───────────────────────────────────────────────────────
  // Toggle between auto-rotate and locking to the CURRENT orientation (whatever
  // the device is showing right now — portrait or either landscape).
  async function handleRotate() {
    try {
      if (orientationLocked) {
        await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.ALL);
        setOrientationLocked(false);
        bumpGestureGen();
        return;
      }
      const current = await ScreenOrientation.getOrientationAsync();
      const O = ScreenOrientation.Orientation;
      const L = ScreenOrientation.OrientationLock;
      const lock =
        current === O.LANDSCAPE_LEFT
          ? L.LANDSCAPE_LEFT
          : current === O.LANDSCAPE_RIGHT
            ? L.LANDSCAPE_RIGHT
            : current === O.PORTRAIT_DOWN
              ? L.PORTRAIT_DOWN
              : L.PORTRAIT_UP;
      await ScreenOrientation.lockAsync(lock);
      setOrientationLocked(true);
      bumpGestureGen();
    } catch {
      // Orientation lock can reject in PiP or multi-window mode — ignore.
    }
  }

  // ── Next / Prev handlers ─────────────────────────────────────────────────
  function handleNavigateTo(
    target: { id: string; uri: string; filename: string },
    opts?: {
      markCurrentPlayed?: boolean;
      creditsNudge?: PendingCreditsNudge;
      /** Load it into the player already on screen (picture-in-picture). */
      keepPlayer?: boolean;
    },
  ) {
    if (opts?.markCurrentPlayed && canPersist) {
      const currentVideoId = currentVideoIdRef.current;
      // Pause, background and unmount can still flush before the route changes.
      skipFlushForRef.current = currentVideoId;
      setVideosPlayedState(db, [currentVideoId], true, Date.now()).catch(() => {});
    } else {
      flushProgress();
    }
    handleBoostEnd();
    if (!rememberSpeed) handleCycleRate(1);

    // Reset UI state; the new video's state arrives via the re-bound listeners.
    setPositionSec(0);
    setDurationSec(0);
    abLoopRef.current = { kind: 'off' };
    setAbLoop(abLoopRef.current);
    setSkipIntroDismissed(false);
    setSnackbarVisible(false);
    setShowSheetVisible(false);
    setCreditsNudge(opts?.creditsNudge ?? null);
    setSubtitleTracks([]);
    setAudioTracks([]);
    setActiveSubtitle(null);
    setActiveAudio(null);
    setZoomHud(null);
    countdownSourceRef.current = null;
    creditsCancelledRef.current = false;
    openedPastMarkRef.current = false;
    openingSeekSecRef.current = null;
    setAutoplayCountdown(null);

    // Changing `uri` recreates the player (expo-video) unless it is kept; the
    // [player, videoId] effect then runs resume + play and the subscription
    // effects re-bind.
    keepPlayerFor(opts?.keepPlayer ? target.uri : null);
    router.setParams({ videoId: target.id, uri: target.uri, title: target.filename });
  }

  function handleNext() {
    if (!next) return;
    const position = lastPositionSecRef.current;
    const duration = lastDurationSecRef.current;
    const candidate = showKey !== null && loadedKey === showKey &&
      fileMarks.creditsStartSec === null &&
      shouldNudgeCredits(position, duration, showPrefs.prefs)
      ? captureCreditsSec(position, duration)
      : null;
    const nudge = showKey !== null && candidate !== null
      ? { showKey, creditsSec: candidate, targetId: next.id }
      : undefined;
    handleNavigateTo(next, { creditsNudge: nudge });
  }

  // ── "Try again" on a video that failed ───────────────────────────────────
  function handleRetryPlayback() {
    const position = lastPositionSecRef.current;
    // The tracks arrive again as on a fresh open, and the saved choices with
    // them. A loaded subtitle file is still in place, so it keeps its turn.
    subtitleRestoreStartedRef.current = subtitles.active !== null;
    audioRestoreStartedRef.current = false;
    userSelectedSubtitleRef.current = false;
    userSelectedAudioRef.current = false;
    ignoreIfReleased(() => {
      // Not replaceAsync: it detours through another native queue, so the seek
      // below could run first and be lost.
      player.replace(source, true);
      if (position > 0) player.currentTime = position;
      player.play();
    }, 'retryPlayback');
  }

  // ── Scrub preview strip (lazy background generation) ─────────────────────
  const previewStrip = usePreviewStrip(videoId, uri, canPersist ? durationSec : 0);
  const previewFor = previewStrip.getFrame;

  // Episode label for the autoplay card ("S04E05", or '' when unparseable).
  const nextEpisodeInfo = next ? parseEpisode(next.filename) : null;
  const nextEpisodeLabel = nextEpisodeInfo
    ? formatEpisodeLabel(nextEpisodeInfo.season, nextEpisodeInfo.episode)
    : '';

  // ── Top-bar right slot: sleep + lock + rotate + tracks buttons ───────────
  const topBarRight = (
    <View style={styles.topBarActions}>
      {!isExternal && (
        <ChromeButton onPress={() => void handleCaptureMoment()}>
          <MaterialIcons name="bookmark-add" size={22} color="#fff" />
        </ChromeButton>
      )}
      <ChromeButton onPress={() => setSleepSheetVisible(true)}>
        <MaterialIcons name="bedtime" size={22} color={sleepTimer ? '#9C8CFF' : '#fff'} />
        {sleepTimer?.kind === 'minutes' && sleepRemainingSec !== null && (
          <Text style={styles.sleepBadge}>{badgeMinutes(sleepRemainingSec)}</Text>
        )}
      </ChromeButton>
      <ChromeButton onPress={() => setLocked(true)}>
        <MaterialIcons name="lock-open" size={22} color="#fff" />
      </ChromeButton>
      <ChromeButton onPress={() => setTracksSheetVisible(true)}>
        <MaterialIcons name="subtitles" size={22} color="#fff" />
      </ChromeButton>
      {showKey !== null && (
        <ChromeButton onPress={() => setShowSheetVisible(true)}>
          <MaterialIcons name="live-tv" size={22} color="#fff" accessibilityLabel="Show settings" />
        </ChromeButton>
      )}
      <ChromeButton onPress={handleRotate}>
        <MaterialIcons
          name={orientationLocked ? 'screen-lock-rotation' : 'screen-rotation'}
          size={22}
          color={orientationLocked ? '#9C8CFF' : '#fff'}
        />
      </ChromeButton>
    </View>
  );

  const zoomAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: zoomScale.value }],
  }));

  const transition = usePlayerTransition({
    videoId,
    windowWidth: stageSize?.width ?? screen.width,
    windowHeight: stageSize?.height ?? screen.height,
    onCompleteDismiss: () => {
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)');
    },
  });

  // Only arm Android auto-enter PiP while this screen is focused, actively
  // playing, not dismissing, and no modal sheet is up — pausing or navigating
  // away immediately disarms auto-enter so swiping home never shrinks the rest
  // of the app.
  const canUsePiP = pictureInPicture && screenFocused && !transition.isDismissing;
  const autoEnterPiP = canUsePiP && playing && !anySheetOpen;

  const { dismiss: dismissPlayer } = transition;

  // Intercept Android back while the player stage is active (no sheet, lock,
  // or coach card up) so hardware back triggers the reverse thumbnail morph.
  // If `/player` is the root route (e.g. cold-start "Open with" external
  // intent), return false so Android exits cleanly back to the calling app.
  useEffect(() => {
    if (anySheetOpen || showCoach || locked || inPiP) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!router.canGoBack()) return false;
      dismissPlayer();
      return true;
    });
    return () => sub.remove();
  }, [anySheetOpen, showCoach, locked, inPiP, dismissPlayer, router]);

  return (
    // Screen-level gesture root, FORCED ACTIVE. expo-video's native VideoView
    // (a SurfaceView) sits behind the gesture layer; on an orientation change —
    // and intermittently — that native surface grabs the Android touch-delivery
    // lock, which permanently kills gestures handled only by the distant
    // app-root GestureHandlerRootView (video + JS keep running, hence the
    // overlay still auto-hides). A plain nested GestureHandlerRootView is a
    // no-op here: RNGestureHandlerRootView.onAttachedToWindow self-disables when
    // it finds an ancestor root (rootViewEnabled = forceActive || !hasAncestor).
    // unstable_forceActive forces this root to install its own touch helper
    // BELOW the surface boundary, so the surface re-grabbing the lock can't
    // cancel the player's gestures. (Documented RNGH workaround for native views
    // that grab the touch lock.)
    <GestureHandlerRootView
      style={styles.root}
      unstable_forceActive
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width > 0 && height > 0) {
          setStageSize((prev) =>
            prev && prev.width === width && prev.height === height ? prev : { width, height },
          );
        }
      }}>
      <Stack.Screen options={{ headerShown: false }} />
      {/* Keep the status bar untouched while entering/dismissing over the
          library screen so Android doesn't dispatch a WindowInsets reflow
          mid-morph (shifting the underlying cards and stalling the spring). */}
      {!transition.isEntering && !transition.isDismissing ? <StatusBar hidden /> : null}

      {/* OLED black backdrop animated independently so the library screen stays
          visible behind the shared thumbnail while entering and dismissing. */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.backdrop, transition.backdropStyle]}
      />

      <Animated.View style={[StyleSheet.absoluteFill, transition.contentStyle]}>
      {/* Layer 1: Video — always mounted so playback/progress are never broken.
          The pointerEvents="none" wrapper keeps the native video view out of
          touch dispatch entirely: expo-video's Android VideoView overrides
          onTouchEvent to consume EVERY touch and re-dispatch synthetic events
          into RN (expo/expo#35479). With native controls off and our own
          gesture layer on top, it must never be a touch target. */}
      <Animated.View style={[StyleSheet.absoluteFill, zoomAnimatedStyle]} pointerEvents="none">
        {!transition.isDismissing && (
          <VideoView
            style={StyleSheet.absoluteFill}
            player={player}
            nativeControls={false}
            contentFit={zoomState.kind === 'mode' && zoomState.mode === 'stretch' ? 'fill' : 'contain'}
            allowsPictureInPicture={canUsePiP}
            startsPictureInPictureAutomatically={autoEnterPiP}
            hidesTextSubtitles
            onFirstFrameRender={transition.onFirstFrameRender}
            onPictureInPictureStart={() => handlePictureInPicture(true)}
            onPictureInPictureStop={() => handlePictureInPicture(false)}
          />
        )}
      </Animated.View>

      {/* Layer 1.5: Subtitle text — above the video, below all chrome, and
          rendered outside the locked/unlocked split below so it stays visible
          while the screen is locked. Outside the zoomed layer too, so Crop
          can't cut it off. A loaded file wins over a built-in track. */}
      {!inPiP && (
        <SubtitleOverlay
          text={subtitles.activeText}
          secondaryText={subtitles.secondaryText}
          styleConfig={subtitleStyle.style}
          lifted={subtitlesLifted(controlsVisible, locked, restingSkipIntro)}
        />
      )}
      <EmbeddedSubtitleOverlay
        player={player}
        hidden={inPiP || subtitles.active !== null}
        styleConfig={subtitleStyle.style}
        lifted={subtitlesLifted(controlsVisible, locked, restingSkipIntro)}
      />

      {!inPiP && (locked ? (
        /* Locked: hide all chrome and gestures; only show the unlock overlay */
        <LockOverlay onUnlock={() => setLocked(false)} />
      ) : (
        <>
          {/* Layer 2: Full-screen gesture catcher (below chrome so buttons still work) */}
          <PlayerGestures
            key={gestureGen}
            onToggleControls={handleToggleControls}
            onDoubleTap={handleDoubleTap}
            onBoostStart={handleBoostStart}
            onBoostEnd={handleBoostEnd}
            onPanStart={handlePanStart}
            onPanMove={handlePanMove}
            onPanEnd={handlePanEnd}
            zoomScale={zoomScale}
            zoomMaxScale={zoomMaxScale}
            onPinchStart={handlePinchStart}
            onPinchUpdate={handlePinchUpdate}
            onPinchEnd={handlePinchEnd}
          >
            {/* Layer 3: Chrome overlay — box-none so empty space falls through to gesture layer */}
            <ControlsOverlay
              playing={playing && !showSheetVisible}
              visible={controlsVisible}
              onAutoHide={handleAutoHide}
            >
              <TopBar
                title={title ?? ''}
                onBack={transition.dismiss}
                right={topBarRight}
              />
              {/* The failure card takes this spot. */}
              {failureReason === null && (
                <CenterControls
                  playing={playing}
                  isEnded={!playing && durationSec > 0 && positionSec >= durationSec - 0.5}
                  onToggle={handleTogglePlay}
                  onPrev={
                    queue
                      ? () => {
                          if (prev) void handleNavigateTo(prev);
                        }
                      : undefined
                  }
                  onNext={queue ? handleNext : undefined}
                  hasPrev={prev !== null}
                  hasNext={next !== null}
                />
              )}
              <View pointerEvents="box-none">
                {introAction !== null && (
                  <SkipIntroPill
                    onPress={handleSkipIntro}
                    style={{ marginRight: spacing.md, marginBottom: spacing.sm }}
                  />
                )}
                <BottomBar
                  positionSec={positionSec}
                  durationSec={durationSec}
                  playing={playing}
                  rate={rate}
                  onSeek={handleUserSeek}
                  onCycleRate={handleUserRate}
                  previewFor={previewFor}
                  momentNoteFor={!isExternal && videoMoments.length > 0 ? momentNoteFor : undefined}
                  displayMode={displayMode}
                  onCycleDisplayMode={handleCycleDisplayMode}
                  markers={seekbarMarkers}
                  hasMoments={!isExternal && videoMoments.length > 0}
                  onPrevMoment={handlePrevMoment}
                  onNextMoment={handleNextMoment}
                  loopRange={abLoopFractions(abLoop, durationSec)}
                  abLoopLabel={abLoop.kind === 'active' ? 'A⇄B' : abLoop.kind === 'a-set' ? 'A…' : 'A-B'}
                  abLoopActive={abLoop.kind === 'active'}
                  onToggleAbLoop={handleToggleAbLoop}
                  onReplayLine={locked ? undefined : handleReplayLine}
                  replayLineActive={replayLineActive}
                />
              </View>
              {snackbarVisible && (
                <View style={styles.snackbarContainer}>
                  <ResumeSnackbar
                    positionSec={resumePositionSec}
                    onDismiss={() => setSnackbarVisible(false)}
                    onRestart={() => {
                      endReplayLine('seek');
                      resumeGapRef.current = null;
                      ignoreIfReleased(() => {
                        player.currentTime = 0;
                        setPositionSec(0);
                        lastPositionSecRef.current = 0;
                        openingSeekSecRef.current = null;
                        openedPastMarkRef.current = false;
                      }, 'resumeRestart');
                    }}
                  />
                </View>
              )}
            </ControlsOverlay>

            {/* A marked intro's Skip Intro shows without the chrome, like the
                autoplay card below: inside PlayerGestures for the gesture
                relation, outside ControlsOverlay so it is not faded out. When
                the chrome is up, the copy above the bottom bar takes over. */}
            {restingSkipIntro && (
              <View
                pointerEvents="box-none"
                style={[
                  styles.skipIntroResting,
                  { right: spacing.md + insets.right, bottom: spacing.xl + insets.bottom },
                ]}>
                <SkipIntroPill onPress={handleSkipIntro} />
              </View>
            )}

            {/* Autoplay-next card: INSIDE PlayerGestures so its buttons get the
                gesture-arena relation (blocksExternalGesture) and a tap can't
                also fire the background single-tap chrome toggle — but outside
                ControlsOverlay, so it shows regardless of chrome visibility
                (the chrome is usually auto-hidden when a video runs to its end). */}
            {autoplayCountdown !== null && next && (
              <View style={styles.snackbarContainer} pointerEvents="box-none">
                <AutoplayCard
                  title={next.filename}
                  episodeLabel={nextEpisodeLabel}
                  thumbUri={next.thumbUri}
                  countdownSec={autoplayCountdown}
                  onCancel={() => {
                    if (countdownSourceRef.current === 'credits') creditsCancelledRef.current = true;
                    countdownSourceRef.current = null;
                    setAutoplayCountdown(null);
                  }}
                  onPlayNow={() => {
                    handleNavigateTo(next, { markCurrentPlayed: countdownSourceRef.current === 'credits' });
                  }}
                />
              </View>
            )}

            {creditsNudge && creditsNudge.targetId === videoId && nudgePrefs.loadedKey === creditsNudge.showKey &&
              resumeCheckedPlayer === player && !snackbarVisible && !savedMoment && (
                <View style={styles.snackbarContainer} pointerEvents="box-none">
                  <CreditsNudgeSnackbar
                    onSet={() => {
                      nudgePrefs.patch({ creditsSec: creditsNudge.creditsSec });
                      setCreditsNudge(null);
                    }}
                    onDismiss={() => {
                      nudgePrefs.bumpNudge();
                      setCreditsNudge(null);
                    }}
                  />
                </View>
              )}

            {savedMoment && (
              <View style={styles.snackbarContainer} pointerEvents="box-none">
                <MomentSnackbar
                  key={savedMoment.id}
                  positionSec={savedMoment.positionMs / 1000}
                  onEdit={() => {
                    setNoteSheetFor(savedMoment);
                    setSavedMoment(null);
                  }}
                  onDismiss={() => setSavedMoment(null)}
                />
              </View>
            )}

            {/* Can't-play card: same placement rationale as the autoplay card. In
                the middle, so the seek bar stays free: after a damaged stretch you
                can move on and try again from there. */}
            {failureReason !== null && (
              <View style={styles.failureContainer} pointerEvents="box-none">
                <PlaybackErrorCard
                  reason={failureReason}
                  onRetry={handleRetryPlayback}
                  onPlayNext={next ? () => handleNavigateTo(next) : undefined}
                />
              </View>
            )}

            {/* No-playable-audio banner: same placement rationale as the
                autoplay card (gesture-arena relation for its close control,
                persistent while chrome auto-hides). Inside the unlocked,
                non-PiP branch, so it hides while locked or in PiP. */}
            {audioNoticeState.banner !== null && (
              <View style={styles.audioNoticeContainer} pointerEvents="box-none">
                <AudioNotice message={audioNoticeState.banner} onDismiss={audioNoticeState.dismissBanner} />
              </View>
            )}

            {/* Subtitle delay bar: same placement rationale as the autoplay
                card above — inside PlayerGestures so its slider and nudge
                buttons get the gesture-arena relation (blocksExternalGesture),
                but outside ControlsOverlay so it stays up while the chrome
                auto-hides during playback. */}
            {delayBarVisible && subtitles.active && (
              <SubtitleDelayBar
                delayMs={subtitles.delayMs}
                onChange={subtitles.setDelayMs}
                onClose={handleDelayBarClose}
              />
            )}
          </PlayerGestures>

          {/* Layer 4: Gesture indicators (pointer-events none, always on top) */}
          <GestureIndicators
            boostActive={boostActive}
            seekFlash={seekFlash}
            seekStepSec={doubleTapSec}
            boostRate={boostRate}
          />
          <PanIndicators
            levelHud={levelHud}
            scrubHud={scrubHud}
            scrubPreviewUri={scrubHud ? previewFor(scrubHud.targetSec) : null}
            zoomHud={zoomHud}
          />

          {sleepSheetVisible && (
            <SleepSheet
              active={sleepTimer}
              remainingSec={sleepRemainingSec}
              onSet={setSleepTimer}
              onClose={() => setSleepSheetVisible(false)}
            />
          )}

          {noteSheetFor && (
            <MomentNoteSheet
              initialNote={noteSheetFor.note ?? ''}
              onSave={handleSaveNote}
              onClose={() => setNoteSheetFor(null)}
            />
          )}

          {showSheetVisible && showTitle !== null && (
            <ShowSheet
              showTitle={showTitle}
              prefs={showPrefs.prefs}
              globalIntroSec={skipIntroSec}
              capture={{
                positionSec: lastPositionSecRef.current,
                durationSec: lastDurationSecRef.current,
              }}
              fileMarks={fileMarks}
              labels={{
                audio: showPrefs.prefs.audio
                  ? matchTrack(audioTracks, showPrefs.prefs.audio)?.label || null
                  : null,
                subtitle: showPrefs.prefs.subtitle && showPrefs.prefs.subtitle !== 'off'
                  ? matchTrack(subtitleTracks, showPrefs.prefs.subtitle)?.label || null
                  : null,
                displayMode: null,
              }}
              onPatch={patchShow}
              onReset={showPrefs.clearAll}
              onClose={() => setShowSheetVisible(false)}
            />
          )}

          {tracksSheetVisible && (
            <TracksSheet
              player={player}
              subtitleTracks={subtitleTracks}
              audioTracks={audioTracks}
              activeSubtitle={activeSubtitle}
              activeAudio={activeAudio}
              subtitles={{
                ...subtitles,
                // The external "None" row: a user subtitle choice, so the
                // replay line ends without turning anything off itself.
                clearSubtitle: () => {
                  endReplayLine('user-subtitle');
                  subtitles.clearSubtitle();
                },
              }}
              onUserSelectSubtitle={onUserSelectSubtitle}
              onUserSelectAudio={onUserSelectAudio}
              onUserPickExternal={onUserPickExternal}
              onAdjustDelay={() => setDelayBarVisible(true)}
              onSearchSubtitles={openSubtitleSearch}
              audioBoostMb={audioBoost.gainMb}
              onSelectAudioBoost={
                audioBoost.available ? (mb) => void audioBoost.setGainMb(mb) : undefined
              }
              onClose={() => setTracksSheetVisible(false)}
            />
          )}

          {subtitleSearchVisible && (
            <SubtitleSearchSheet
              visible={subtitleSearchVisible}
              cues={subtitles.cues}
              delayMs={subtitles.delayMs}
              positionSec={positionSec}
              onSeek={handleUserSeek}
              onClose={closeSubtitleSearch}
            />
          )}
        </>
      ))}

      {/* Toast renders above everything, locked or not (sleep expiry can fire
          while the lock overlay is up). */}
      {!inPiP && toast && (
        <View style={styles.snackbarContainer} pointerEvents="none">
          <PlayerToast message={toast} />
        </View>
      )}

      {!inPiP && showStorageSheet && (
        <MomentsStorageSheet
          onOpenSettings={() => {
            setShowStorageSheet(false);
            void openAllFilesAccessSettings();
          }}
          onDismiss={() => setShowStorageSheet(false)}
        />
      )}

      {/* Coach mark: last child of the outermost view, after the gesture
          layer, the controls overlay, and the autoplay card, so it is on top
          of everything and no sibling can steal its touches. See the
          gesture-arena warning in gesture-coach-card.tsx — this is a plain
          overlay, not wired into any gesture relation. */}
      {!inPiP && showCoach ? <GestureCoachCard onDismiss={playerCoach.dismiss} /> : null}
      </Animated.View>

      <PlayerTransitionOverlay props={transition.overlayProps} />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  backdrop: {
    backgroundColor: '#000',
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  skipIntroResting: {
    position: 'absolute',
  },
  audioNoticeContainer: {
    position: 'absolute',
    // Below the top bar, so the chrome's back button stays reachable.
    top: 72,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  failureContainer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  snackbarContainer: {
    position: 'absolute',
    bottom: 60,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  sleepBadge: {
    position: 'absolute',
    bottom: 4,
    right: 3,
    fontSize: 9,
    fontWeight: '700',
    color: '#9C8CFF',
  },
});
