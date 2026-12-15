import { Ionicons } from '@expo/vector-icons';
import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import * as MediaLibrary from 'expo-media-library';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  ToastAndroid,
  View,
} from 'react-native';

import { AppBar } from '@/components/app-bar';
import { adaptiveSheetStyle } from '@/components/constrained-container';
import { ListItem } from '@/components/list-item';
import { MomentNoteSheet } from '@/components/player/moment-note-sheet';
import { PressableScale } from '@/components/pressable-scale';
import { Screen } from '@/components/screen';
import { SettingsGroup } from '@/components/settings-group';
import {
  deleteMoments,
  getMoments,
  updateMomentNote,
  updateMomentVideoLink,
} from '@/db/moments-repo';
import { useLibraryData } from '@/library/library-provider';
import { CLIP_LENGTH_OPTIONS, computeClipRange, type ClipLengthSec } from '@/moments/clip-range';
import { syncManifest } from '@/moments/moments-store';
import { resolveMomentTarget } from '@/moments/resolve-moment-video';
import { saveFrameToGallery } from '@/moments/save-to-gallery';
import { shareFiles } from '@/moments/share-moments';
import { deleteFrame } from '@/moments/storage';
import type { Moment } from '@/moments/types';
import { ClipExporter } from '@/native/clip-exporter';
import { formatTime } from '@/player/format-time';
import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

const CLIP_ALBUM = '53XY';

/** Best-effort removal of a temporary exported clip in `Paths.cache/clips/`. */
function deleteTempClip(uri: string) {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (e) {
    console.warn('[moments] failed to delete temporary clip:', e);
  }
}

export default function MomentScreen() {
  const { momentId } = useLocalSearchParams<{ momentId: string }>();
  const { colors, spacing, radius } = useTheme();
  const { twoPaneMoment, widthClass, horizontalPadding } = useLayout();
  const db = useSQLiteContext();
  const router = useRouter();
  const { videos } = useLibraryData();

  const [moment, setMoment] = useState<Moment | null>(null);
  const [loading, setLoading] = useState(true);
  const [noteOpen, setNoteOpen] = useState(false);
  const [clipPickerOpen, setClipPickerOpen] = useState(false);
  const [exportingClip, setExportingClip] = useState(false);
  const [exportedClip, setExportedClip] = useState<{ uri: string; lengthSec: ClipLengthSec } | null>(
    null,
  );
  const [savingClip, setSavingClip] = useState(false);

  // Synchronous re-entrancy locks: state updates are async, so a quick double
  // tap could otherwise start two exports/saves before `exportingClip` /
  // `savingClip` re-render.
  const exportingRef = useRef(false);
  const savingRef = useRef(false);
  const mountedRef = useRef(true);
  const activeMomentIdRef = useRef(momentId);

  useEffect(() => {
    activeMomentIdRef.current = momentId;
  }, [momentId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getMoments(db)
      .then((all) => {
        if (cancelled) return;
        setMoment(all.find((m) => m.id === momentId) ?? null);
        setLoading(false);
      })
      .catch((e) => {
        console.warn('[moments] failed to load moment:', e);
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [db, momentId]);

  const rewriteManifest = useCallback(async () => {
    try {
      await syncManifest(db);
    } catch (e) {
      console.warn('[moments] failed to rewrite manifest:', e);
    }
  }, [db]);

  const onPlay = useCallback(() => {
    if (!moment) return;
    const target = resolveMomentTarget(moment, videos);
    if (target.kind === 'missing') return;

    // A relinked moment heals itself, so the next play is an exact hit rather
    // than another filename search. Fired off without blocking navigation —
    // the user tapped Play, so play.
    if (target.kind === 'relinked') {
      updateMomentVideoLink(db, moment.id, target.video.id, target.video.uri)
        .then(rewriteManifest)
        .catch((e) => console.warn('[moments] failed to relink moment:', e));
    }

    router.push({
      pathname: '/player',
      params: {
        videoId: target.video.id,
        uri: target.video.uri,
        title: target.video.filename,
        startMs: String(moment.positionMs),
      },
    });
  }, [db, moment, rewriteManifest, router, videos]);

  const onSaveNote = useCallback(
    (note: string) => {
      if (!moment) return;
      const previousNote = moment.note;
      const trimmed = note.trim() || null;
      setMoment({ ...moment, note: trimmed });
      updateMomentNote(db, moment.id, trimmed)
        .then(rewriteManifest)
        .catch((e) => {
          console.warn('[moments] failed to save note:', e);
          // The optimistic update above is now wrong — the database still has
          // the old note. Roll local state back so the UI doesn't show a note
          // that silently reverts next time the moment is opened.
          setMoment((current) =>
            current && current.id === moment.id ? { ...current, note: previousNote } : current,
          );
          Alert.alert('Note not saved', 'Something went wrong saving your note. Please try again.');
        });
    },
    [db, moment, rewriteManifest],
  );

  const onSaveToGallery = useCallback(async () => {
    if (!moment?.frameUri) return;
    const result = await saveFrameToGallery(moment.frameUri);
    if (result === 'saved') {
      if (Platform.OS === 'android') ToastAndroid.show('Saved to gallery', ToastAndroid.SHORT);
    } else if (result === 'denied') {
      Alert.alert('Permission needed', 'Allow photo access to save this frame to your gallery.');
    } else {
      Alert.alert('Could not save', 'Something went wrong saving the frame.');
    }
  }, [moment]);

  const onExportClipLength = useCallback(
    async (lengthSec: ClipLengthSec) => {
      if (!moment || exportingRef.current || !ClipExporter.isAvailable()) return;
      const resolved = resolveMomentTarget(moment, videos);
      if (resolved.kind === 'missing') {
        setClipPickerOpen(false);
        return;
      }

      const exportMomentId = moment.id;
      exportingRef.current = true;
      setClipPickerOpen(false);
      setExportingClip(true);
      try {
        const durationMs = resolved.video.durationMs ?? moment.durationMs;
        const { startMs, endMs } = computeClipRange(moment.positionMs, durationMs, lengthSec);
        const clipsDir = new Directory(Paths.cache, 'clips');
        if (!clipsDir.exists) clipsDir.create({ intermediates: true });
        const outFile = new File(clipsDir, `${moment.id}-${lengthSec}s.mp4`);
        const result = await ClipExporter.exportClip(
          resolved.video.uri,
          startMs,
          endMs,
          outFile.uri,
        );
        if (!mountedRef.current || activeMomentIdRef.current !== exportMomentId) {
          // The user left (or switched moments) mid-export — nobody will see
          // the "Clip ready" sheet, so don't leave the MP4 behind in cache.
          deleteTempClip(result.uri);
          return;
        }
        setExportedClip({ uri: result.uri, lengthSec });
      } catch (e) {
        console.warn('[moments] failed to export clip:', e);
        if (!mountedRef.current || activeMomentIdRef.current !== exportMomentId) return;
        Alert.alert(
          'Export failed',
          'Could not export a clip from this video. Some codecs or containers cannot be remuxed directly.',
        );
      } finally {
        exportingRef.current = false;
        if (mountedRef.current) setExportingClip(false);
      }
    },
    [moment, videos],
  );

  const onCloseClipModal = useCallback(() => {
    if (savingRef.current) return;
    // Closing without sharing: the temp MP4 is no longer reachable from the UI.
    if (exportedClip) deleteTempClip(exportedClip.uri);
    setExportedClip(null);
  }, [exportedClip]);

  const onShareClip = useCallback(async () => {
    if (!exportedClip || savingRef.current) return;
    const uri = exportedClip.uri;
    setExportedClip(null);
    try {
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Sharing unavailable', 'Sharing is not available on this device.');
        return;
      }
      await Sharing.shareAsync(uri, { mimeType: 'video/mp4' });
    } catch (e) {
      console.warn('[moments] failed to share clip:', e);
      if (!mountedRef.current) return;
      Alert.alert('Share failed', 'Something went wrong sharing this clip.');
    }
  }, [exportedClip]);

  const onSaveClipToGallery = useCallback(async () => {
    if (!exportedClip || savingRef.current) return;
    const uri = exportedClip.uri;
    const saveMomentId = activeMomentIdRef.current;
    const isStale = () => !mountedRef.current || activeMomentIdRef.current !== saveMomentId;
    savingRef.current = true;
    setSavingClip(true);
    try {
      const { granted } = await MediaLibrary.requestPermissionsAsync(true);
      if (isStale()) return;
      if (!granted) {
        Alert.alert('Permission needed', 'Allow media access to save this clip to your gallery.');
        return;
      }
      const asset = await MediaLibrary.Asset.create(uri);
      // The gallery now owns a copy; the cached temp file is no longer needed.
      deleteTempClip(uri);
      try {
        const album = await MediaLibrary.Album.get(CLIP_ALBUM);
        if (album) await album.add([asset]);
        else await MediaLibrary.Album.create(CLIP_ALBUM, [asset], true);
      } catch (e) {
        console.warn('[moments] saved clip but could not file it under album:', e);
      }
      if (isStale()) return;
      setExportedClip(null);
      if (Platform.OS === 'android') ToastAndroid.show('Saved clip to gallery', ToastAndroid.SHORT);
    } catch (e) {
      console.warn('[moments] failed to save clip to gallery:', e);
      if (isStale()) return;
      Alert.alert('Could not save', 'Something went wrong saving the clip to your gallery.');
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSavingClip(false);
    }
  }, [exportedClip]);

  const onDelete = useCallback(() => {
    // Deleting mid-export would race the remux reading this moment's source.
    if (!moment || exportingRef.current) return;
    Alert.alert('Delete moment', 'Delete this moment and its saved frame?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (exportingRef.current) return;
          // Row first, then the file: if the database delete throws, the
          // frame survives and the row still resolves to it — a leaked JPEG
          // nothing references, invisible to the user. Deleting the frame
          // first risks the opposite: a row that outlives its file and
          // renders permanently broken. Do not reorder this.
          try {
            await deleteMoments(db, [moment.id]);
            deleteFrame(moment.frameUri);
            await rewriteManifest();
            router.back();
          } catch (e) {
            console.warn('[moments] failed to delete moment:', e);
            Alert.alert('Delete failed', 'Something went wrong deleting this moment. Please try again.');
          }
        },
      },
    ]);
  }, [db, moment, rewriteManifest, router]);

  if (loading) {
    return (
      <Screen style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
        <AppBar title="Moment" variant="detail" onBack={() => router.back()} />
      </Screen>
    );
  }

  if (!moment) {
    return (
      <Screen style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
        <AppBar title="Moment" variant="detail" onBack={() => router.back()} />
        <View style={{ alignItems: 'center', justifyContent: 'center', flex: 1, paddingBottom: spacing.xl * 2 }}>
          <Ionicons name="bookmark-outline" size={64} color={colors.onSurfaceVariant ?? '#444'} />
          <Text
            style={{
              color: colors.onSurface,
              fontSize: 18,
              fontWeight: '600',
              marginTop: spacing.md,
              textAlign: 'center',
            }}>
            This moment is no longer available.
          </Text>
        </View>
      </Screen>
    );
  }

  const target = resolveMomentTarget(moment, videos);
  const missing = target.kind === 'missing';
  const clipExportAvailable = ClipExporter.isAvailable();

  const frameView = moment.frameUri ? (
    <Image
      source={{ uri: moment.frameUri }}
      style={[
        styles.frame,
        twoPaneMoment && styles.frameTwoPane,
        { borderRadius: radius.md },
      ]}
      contentFit="contain"
      transition={120}
    />
  ) : (
    <View
      style={[
        styles.frame,
        twoPaneMoment && styles.frameTwoPane,
        styles.placeholder,
        { borderRadius: radius.md, backgroundColor: colors.surfaceVariant ?? '#222' },
      ]}>
      <Ionicons name="image-outline" size={40} color={colors.onSurfaceVariant ?? '#888'} />
    </View>
  );

  const detailBody = (
    <>
      <Text
        style={[
          styles.subtitle,
          { color: colors.onSurfaceVariant ?? '#888', marginTop: twoPaneMoment ? 0 : spacing.md },
        ]}>
        {[
          moment.episodeLabel,
          formatTime(moment.positionMs / 1000),
          new Date(moment.createdAt).toLocaleDateString(),
        ]
          .filter(Boolean)
          .join('  ·  ')}
      </Text>

      {moment.note ? (
        <Text style={[styles.note, { color: colors.onSurface, marginTop: spacing.sm }]}>
          {moment.note}
        </Text>
      ) : null}

      {missing && (
        <Text style={[styles.missing, { color: colors.error ?? '#f66', marginTop: spacing.sm }]}>
          File no longer on this device
        </Text>
      )}

      <View style={{ marginTop: spacing.lg }}>
        <SettingsGroup insetDividers={false}>
          <ListItem
            title="Play from here"
            subtitle={missing ? 'File no longer on this device' : undefined}
            onPress={missing ? undefined : onPlay}
          />
          <ListItem
            title={moment.note ? 'Edit note' : 'Add note'}
            onPress={() => setNoteOpen(true)}
          />
          {clipExportAvailable && (
            <ListItem
              title={exportingClip ? 'Exporting clip…' : 'Export clip'}
              subtitle={
                missing
                  ? 'File no longer on this device'
                  : exportingClip
                    ? 'Remuxing lossless MP4 clip'
                    : 'Save or share a 5s, 10s, or 15s clip'
              }
              trailing={exportingClip ? <ActivityIndicator size="small" color={colors.primary} /> : undefined}
              onPress={missing || exportingClip ? undefined : () => setClipPickerOpen(true)}
            />
          )}
          <ListItem
            title="Share frame"
            subtitle={moment.frameUri ? undefined : 'This moment has no saved frame'}
            onPress={moment.frameUri ? () => void shareFiles([moment.frameUri!]) : undefined}
          />
          <ListItem
            title="Save frame to gallery"
            subtitle={moment.frameUri ? undefined : 'This moment has no saved frame'}
            onPress={moment.frameUri ? onSaveToGallery : undefined}
          />
          <ListItem
            title="Delete moment"
            subtitle={exportingClip ? 'Wait for the clip export to finish' : undefined}
            onPress={exportingClip ? undefined : onDelete}
          />
        </SettingsGroup>
      </View>
    </>
  );

  return (
    <Screen style={{ paddingHorizontal: horizontalPadding, paddingTop: spacing.lg }}>
      <AppBar title={moment.title} variant="detail" onBack={() => router.back()} />

      {twoPaneMoment ? (
        <View style={[styles.twoPaneRoot, { gap: spacing.xl }]}>
          <View style={styles.framePane}>{frameView}</View>
          <ScrollView style={styles.infoPane} contentContainerStyle={{ paddingBottom: spacing.xl }}>
            {detailBody}
          </ScrollView>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: spacing.xl }}>
          {frameView}
          {detailBody}
        </ScrollView>
      )}

      {noteOpen && (
        <MomentNoteSheet
          initialNote={moment.note ?? ''}
          onSave={onSaveNote}
          onClose={() => setNoteOpen(false)}
        />
      )}

      {clipPickerOpen && (
        <Modal transparent animationType="slide" onRequestClose={() => setClipPickerOpen(false)}>
          <Pressable style={styles.sheetBackdrop} onPress={() => setClipPickerOpen(false)}>
            <Pressable
              style={[
                styles.sheet,
                adaptiveSheetStyle(widthClass !== 'compact'),
                {
                  width: widthClass !== 'compact' ? '100%' : undefined,
                  backgroundColor: colors.surface ?? '#1e1e1e',
                  borderRadius: radius.xl,
                  paddingTop: spacing.lg,
                  paddingBottom: spacing.xl,
                  paddingHorizontal: spacing.lg,
                  marginHorizontal: spacing.md,
                },
              ]}>
              <View style={[styles.sheetHandle, { backgroundColor: colors.outline ?? '#555' }]} />
              <Text style={[styles.sheetHeader, { color: colors.onSurface }]}>Export clip</Text>
              <Text
                style={[
                  styles.sheetSubtitle,
                  { color: colors.onSurfaceVariant ?? '#999', marginTop: spacing.xs },
                ]}>
                Choose clip length centered on this moment
              </Text>
              <View style={[styles.lengthRow, { gap: spacing.sm, marginTop: spacing.lg }]}>
                {CLIP_LENGTH_OPTIONS.map((len) => (
                  <PressableScale
                    key={len}
                    onPress={() => void onExportClipLength(len)}
                    style={[
                      styles.lengthChip,
                      {
                        backgroundColor: colors.surfaceVariant ?? 'rgba(255,255,255,0.08)',
                        borderRadius: radius.md,
                        paddingVertical: spacing.md,
                      },
                    ]}>
                    <Text style={[styles.lengthChipText, { color: colors.onSurface }]}>{len}s</Text>
                  </PressableScale>
                ))}
              </View>
              <View style={[styles.sheetActions, { marginTop: spacing.lg }]}>
                <PressableScale onPress={() => setClipPickerOpen(false)}>
                  <Text style={[styles.sheetActionText, { color: colors.onSurfaceVariant ?? '#999' }]}>
                    Cancel
                  </Text>
                </PressableScale>
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      )}

      {exportedClip && (
        <Modal
          transparent
          animationType="slide"
          onRequestClose={onCloseClipModal}>
          <Pressable style={styles.sheetBackdrop} onPress={onCloseClipModal}>
            <Pressable
              style={[
                styles.sheet,
                adaptiveSheetStyle(widthClass !== 'compact'),
                {
                  width: widthClass !== 'compact' ? '100%' : undefined,
                  backgroundColor: colors.surface ?? '#1e1e1e',
                  borderRadius: radius.xl,
                  paddingTop: spacing.lg,
                  paddingBottom: spacing.xl,
                  paddingHorizontal: spacing.lg,
                  marginHorizontal: spacing.md,
                },
              ]}>
              <View style={[styles.sheetHandle, { backgroundColor: colors.outline ?? '#555' }]} />
              <Text style={[styles.sheetHeader, { color: colors.onSurface }]}>Clip ready</Text>
              <Text
                style={[
                  styles.sheetSubtitle,
                  { color: colors.onSurfaceVariant ?? '#999', marginTop: spacing.xs },
                ]}>
                {`${exportedClip.lengthSec}s MP4 clip exported`}
              </Text>
              <View style={{ marginTop: spacing.md }}>
                <SettingsGroup insetDividers={false}>
                  <ListItem
                    title="Share clip"
                    onPress={savingClip ? undefined : () => void onShareClip()}
                  />
                  <ListItem
                    title={savingClip ? 'Saving to gallery…' : 'Save to gallery'}
                    trailing={
                      savingClip ? <ActivityIndicator size="small" color={colors.primary} /> : undefined
                    }
                    onPress={savingClip ? undefined : () => void onSaveClipToGallery()}
                  />
                </SettingsGroup>
              </View>
              <View style={[styles.sheetActions, { marginTop: spacing.md }]}>
                <PressableScale onPress={onCloseClipModal}>
                  <Text style={[styles.sheetActionText, { color: colors.onSurfaceVariant ?? '#999' }]}>
                    Close
                  </Text>
                </PressableScale>
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  twoPaneRoot: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  framePane: {
    flex: 1.15,
    justifyContent: 'center',
    paddingBottom: 16,
  },
  infoPane: {
    flex: 0.85,
  },
  frame: {
    width: '100%',
    aspectRatio: 16 / 9,
  },
  frameTwoPane: {
    maxHeight: '100%',
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  note: {
    fontSize: 15,
    lineHeight: 21,
  },
  missing: {
    fontSize: 13,
    fontWeight: '600',
  },
  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    marginBottom: 24,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 12,
  },
  sheetHeader: {
    fontSize: 16,
    fontWeight: '700',
  },
  sheetSubtitle: {
    fontSize: 13,
  },
  lengthRow: {
    flexDirection: 'row',
  },
  lengthChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lengthChipText: {
    fontSize: 15,
    fontWeight: '700',
  },
  sheetActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheetActionText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
