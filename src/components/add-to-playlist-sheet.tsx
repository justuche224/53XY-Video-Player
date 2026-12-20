import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from './app-text';
import { IconButton } from './icon-button';
import { getAllPlaylists, createPlaylist, addItems, type PlaylistRow } from '@/db/playlists-repo';
import { adaptiveSheetStyle } from './constrained-container';
import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

export function AddToPlaylistSheet({
  videoIds,
  visible,
  onClose,
}: {
  videoIds: string[];
  visible: boolean;
  onClose: () => void;
}) {
  const db = useSQLiteContext();
  const { colors, radius, spacing } = useTheme();
  const { widthClass } = useLayout();
  const insets = useSafeAreaInsets();
  const [playlists, setPlaylists] = useState<PlaylistRow[]>([]);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setCreating(false);
    setNewName('');
    setSubmitting(false);
    submittingRef.current = false;
    getAllPlaylists(db)
      .then((list) => {
        if (!cancelled) setPlaylists(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [visible, db]);

  const handleSelect = async (playlistId: string) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await addItems(db, playlistId, videoIds);
      onClose();
    } catch {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const p = await createPlaylist(db, name);
      await addItems(db, p.id, videoIds);
      onClose();
    } catch {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/*
        A React Native Modal is its own Android window and does not inherit the
        activity's `windowSoftInputMode="adjustResize"`, so this sheet would sit
        under the keyboard its own input raises. Padding the bottom shrinks the
        backdrop by the keyboard's height. Same fix as moment-note-sheet.tsx.
      */}
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Pressable
            style={[
              styles.sheet,
              adaptiveSheetStyle(widthClass !== 'compact'),
              {
                backgroundColor: colors.surfaceContainerLow ?? colors.surface ?? '#1b1b1b',
                borderTopLeftRadius: radius.xl,
                borderTopRightRadius: radius.xl,
                padding: spacing.lg,
                paddingBottom: spacing.lg + insets.bottom,
                maxHeight: '80%',
              },
            ]}
            onPress={() => {}}>
            <View style={styles.header}>
              <AppText variant="headline" style={{ flex: 1 }}>Add to Playlist</AppText>
              {creating ? (
                <IconButton name="close" accessibilityLabel="Cancel new playlist" onPress={() => setCreating(false)} />
              ) : (
                <IconButton name="add" accessibilityLabel="Create new playlist" onPress={() => setCreating(true)} />
              )}
            </View>

            {creating ? (
              <View style={{ gap: spacing.md, marginTop: spacing.md }}>
                <TextInput
                  style={[
                    styles.input,
                    { color: colors.onSurface, borderColor: colors.outline },
                  ]}
                  placeholder="New playlist name..."
                  placeholderTextColor={colors.onSurfaceVariant}
                  value={newName}
                  onChangeText={setNewName}
                  autoFocus
                  onSubmitEditing={handleCreate}
                />
                <Pressable
                  disabled={submitting}
                  style={[styles.button, { backgroundColor: colors.primary, opacity: submitting ? 0.6 : 1 }]}
                  onPress={handleCreate}>
                  <AppText variant="body" style={{ color: colors.onPrimary, fontWeight: '700' }}>
                    Create & Add
                  </AppText>
                </Pressable>
              </View>
            ) : (
              <FlatList
                data={playlists}
                keyExtractor={(item) => item.id}
                style={{ marginTop: spacing.md }}
                ListEmptyComponent={
                  <AppText variant="body" style={{ color: colors.onSurfaceVariant, textAlign: 'center', marginTop: spacing.xl }}>
                    No playlists yet. Create one to get started!
                  </AppText>
                }
                renderItem={({ item }) => (
                  <Pressable
                    style={({ pressed }) => [
                      styles.row,
                      { backgroundColor: pressed ? colors.surfaceVariant : 'transparent' },
                    ]}
                    onPress={() => handleSelect(item.id)}>
                    <View style={{ flex: 1, paddingVertical: spacing.md }}>
                      <AppText variant="title">{item.name}</AppText>
                      <AppText variant="body" style={{ color: colors.onSurfaceVariant }}>
                        {item.itemCount} item{item.itemCount === 1 ? '' : 's'}
                      </AppText>
                    </View>
                    <IconButton
                      name="add_circle"
                      accessibilityLabel={`Add to ${item.name}`}
                      onPress={() => handleSelect(item.id)}
                    />
                  </Pressable>
                )}
              />
            )}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { width: '100%' },
  header: { flexDirection: 'row', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginHorizontal: -16 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  button: {
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
});
