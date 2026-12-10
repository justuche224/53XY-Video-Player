// src/components/player/subtitle-search-sheet.tsx
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/pressable-scale';
import { SearchBar } from '@/components/search-bar';
import { formatTime } from '@/player/format-time';
import {
  findNearestCueIndex,
  searchCues,
  type SubtitleSearchHit,
} from '@/subtitles/search-cues';
import type { Cue } from '@/subtitles/types';
import { useTheme } from '@/theme/theme-provider';

export interface SubtitleSearchSheetProps {
  visible: boolean;
  cues: readonly Cue[];
  delayMs: number;
  positionSec: number;
  onSeek: (sec: number) => void;
  onClose: () => void;
}

export function SubtitleSearchSheet({
  visible,
  cues,
  delayMs,
  positionSec,
  onSeek,
  onClose,
}: SubtitleSearchSheetProps) {
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const listRef = useRef<ComponentRef<typeof FlashList<SubtitleSearchHit>>>(null);

  useEffect(() => {
    if (!visible) setQuery('');
  }, [visible]);

  const hits = useMemo(() => searchCues(cues, query, delayMs), [cues, query, delayMs]);

  const activeIndex = useMemo(
    () => findNearestCueIndex(cues, positionSec * 1000, delayMs),
    [cues, positionSec, delayMs],
  );

  // Read through a ref so 1Hz `timeUpdate` ticks don't re-trigger the
  // open-scroll effect below (which would yank the list out from under the
  // user's finger while they browse).
  const activeIndexRef = useRef(activeIndex);
  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);
  const didScrollOnOpenRef = useRef(false);

  // Scroll to the active cue once when the sheet opens (or the query is
  // cleared back to empty) — never again on later position updates.
  useEffect(() => {
    if (!visible || query.trim().length > 0) {
      didScrollOnOpenRef.current = false;
      return;
    }
    if (didScrollOnOpenRef.current || hits.length === 0) return;
    const index = activeIndexRef.current;
    if (index <= 0 || index >= hits.length) {
      didScrollOnOpenRef.current = true;
      return;
    }
    const id = requestAnimationFrame(() => {
      didScrollOnOpenRef.current = true;
      try {
        listRef.current?.scrollToIndex({
          index,
          animated: false,
          viewPosition: 0.3,
        });
      } catch {
        // Ignore if layout has not measured yet.
      }
    });
    return () => cancelAnimationFrame(id);
  }, [visible, query, hits.length]);

  const handleSelectHit = useCallback(
    (hit: SubtitleSearchHit) => {
      onSeek(hit.displayStartMs / 1000);
      onClose();
    },
    [onSeek, onClose],
  );

  const renderItem = useCallback(
    ({ item }: { item: SubtitleSearchHit }) => {
      const isActive = item.index === activeIndex;
      const timestamp = formatTime(item.displayStartMs / 1000);

      return (
        <PressableScale
          onPress={() => handleSelectHit(item)}
          style={[
            styles.row,
            {
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: radius.md,
              backgroundColor: isActive
                ? (colors.primaryContainer ?? 'rgba(144,202,249,0.16)')
                : 'transparent',
            },
          ]}>
          <View
            style={[
              styles.pill,
              {
                borderRadius: radius.pill,
                backgroundColor: isActive
                  ? (colors.primary ?? '#90caf9')
                  : (colors.surfaceContainerHigh ?? colors.surfaceVariant ?? 'rgba(255,255,255,0.08)'),
              },
            ]}>
            <Text
              style={[
                styles.pillText,
                {
                  color: isActive
                    ? (colors.onPrimary ?? '#000')
                    : (colors.onSurfaceVariant ?? '#aaa'),
                },
              ]}>
              {timestamp}
            </Text>
          </View>
          <Text
            style={[
              styles.cueText,
              {
                color: isActive
                  ? (colors.onPrimaryContainer ?? colors.onSurface ?? '#fff')
                  : (colors.onSurface ?? '#fff'),
                fontWeight: isActive ? '600' : '400',
              },
            ]}>
            {item.cue.text}
          </Text>
        </PressableScale>
      );
    },
    [activeIndex, colors, handleSelectHit, radius.md, radius.pill, spacing.md, spacing.sm],
  );

  const countLabel =
    query.trim().length > 0 ? `${hits.length} / ${cues.length}` : `${cues.length}`;

  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.fill}
        // Android already resizes the window for the keyboard; adding padding
        // on top double-shrinks the sheet and pushes the header off-screen in
        // landscape.
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface ?? '#1e1e1e',
                borderTopLeftRadius: radius.xl,
                borderTopRightRadius: radius.xl,
                paddingTop: spacing.md,
                paddingBottom: Math.max(spacing.md, insets.bottom),
              },
            ]}>
            <View style={[styles.handle, { backgroundColor: colors.outline ?? '#555' }]} />

            <View
              style={[
                styles.headerRow,
                { paddingHorizontal: spacing.lg, marginBottom: spacing.sm },
              ]}>
              <Text style={[styles.title, { color: colors.onSurface ?? '#fff' }]}>
                Search dialogue
              </Text>
              <Text style={[styles.count, { color: colors.onSurfaceVariant ?? '#aaa' }]}>
                {countLabel}
              </Text>
            </View>

            <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.sm }}>
              <SearchBar value={query} onChangeText={setQuery} onClose={onClose} />
            </View>

            <View style={styles.listContainer}>
              <FlashList
                ref={listRef}
                data={hits}
                keyExtractor={(item) => String(item.index)}
                renderItem={renderItem}
                extraData={activeIndex}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                  paddingHorizontal: spacing.md,
                  paddingBottom: spacing.md,
                }}
                ListEmptyComponent={
                  <View style={styles.empty}>
                    <Text style={[styles.emptyText, { color: colors.onSurfaceVariant ?? '#aaa' }]}>
                      {cues.length === 0 ? 'No subtitles loaded' : 'No matching dialogue'}
                    </Text>
                  </View>
                }
              />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    height: '75%',
    maxHeight: '85%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  count: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  listContainer: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    minHeight: 44,
  },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 1,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  cueText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  empty: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
  },
});
