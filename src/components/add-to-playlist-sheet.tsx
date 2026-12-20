import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from './app-text';
import { ExpressiveSheet } from './expressive-sheet';
import { IconButton } from './icon-button';
import { PillButton } from './pill-button';
import { getAllPlaylists, createPlaylist, addItems, type PlaylistRow } from '@/db/playlists-repo';
import { useTheme } from '@/theme/theme-provider';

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

  return (
    <ExpressiveSheet
      visible={visible}
      onDismiss={onClose}
      avoidKeyboard
      contentStyle={{ paddingHorizontal: spacing.lg, maxHeight: 480 }}>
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
              {
                color: colors.onSurface,
                borderColor: colors.outline,
                borderRadius: radius.md,
              },
            ]}
            placeholder="New playlist name..."
            placeholderTextColor={colors.onSurfaceVariant}
            value={newName}
            onChangeText={setNewName}
            autoFocus
            onSubmitEditing={handleCreate}
          />
          <View style={{ opacity: submitting ? 0.6 : 1 }}>
            <PillButton label="Create & Add" onPress={handleCreate} tone="filled" />
          </View>
        </View>
      ) : (
        <FlatList
          data={playlists}
          keyExtractor={(item) => item.id}
          style={{ marginTop: spacing.md, flexGrow: 0 }}
          ListEmptyComponent={
            <AppText variant="body" style={{ color: colors.onSurfaceVariant, textAlign: 'center', marginTop: spacing.xl }}>
              No playlists yet. Create one to get started!
            </AppText>
          }
          renderItem={({ item }) => (
            <Pressable
              style={({ pressed }) => [
                styles.row,
                {
                  borderRadius: radius.md,
                  backgroundColor: pressed ? (colors.surfaceContainerHigh ?? colors.surfaceVariant) : 'transparent',
                },
              ]}
              onPress={() => handleSelect(item.id)}>
              <View style={{ flex: 1, paddingVertical: spacing.md }}>
                <AppText variant="title">{item.name}</AppText>
                <AppText variant="meta" style={{ color: colors.onSurfaceVariant }}>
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
    </ExpressiveSheet>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, marginHorizontal: -12 },
  input: {
    borderWidth: 1,
    padding: 12,
    fontSize: 16,
  },
});
