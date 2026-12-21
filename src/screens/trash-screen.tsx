import { FlashList } from '@shopify/flash-list';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Appbar,
  Button,
  Icon,
  IconButton,
  Snackbar,
  Surface,
  Text,
  useTheme,
} from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import type { NoteRow } from '@/db/schema';
import { notesService, subscribeVaultChanged } from '@/services';
import { radius, spacing } from '@/theme';

export function TrashScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const [trashed, setTrashed] = useState<NoteRow[]>([]);
  const [deletingNote, setDeletingNote] = useState<NoteRow | null>(null);
  const [emptyConfirmOpen, setEmptyConfirmOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  const refreshTrash = useCallback(() => {
    setTrashed(notesService.listTrashed());
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshTrash();
    }, [refreshTrash]),
  );

  useEffect(() => {
    return subscribeVaultChanged(refreshTrash);
  }, [refreshTrash]);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content title="Trash" subtitle={`${trashed.length} items`} />
        {trashed.length > 0 ? (
          <Button
            compact
            textColor={theme.colors.error}
            onPress={() => setEmptyConfirmOpen(true)}
          >
            Empty
          </Button>
        ) : null}
      </Appbar.Header>

      {trashed.length === 0 ? (
        <View style={styles.empty}>
          <Icon source="delete-empty-outline" size={56} color={theme.colors.onSurfaceVariant} />
          <Text variant="titleMedium">Trash is empty</Text>
          <Text
            variant="bodyMedium"
            style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center' }}
          >
            Deleted notes appear here so you can restore them or remove them permanently.
          </Text>
        </View>
      ) : (
        <View style={styles.listWrap}>
          <FlashList
            data={trashed}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{
              paddingTop: spacing.xs,
              paddingBottom: insets.bottom + spacing.lg,
            }}
            renderItem={({ item }) => (
              <Surface
                elevation={1}
                style={[
                  styles.card,
                  {
                    backgroundColor: theme.colors.elevation.level1,
                    borderColor: theme.colors.outlineVariant,
                  },
                ]}
              >
                <View style={styles.row}>
                  <View style={styles.main}>
                    <Text variant="titleMedium" numberOfLines={1} style={styles.title}>
                      {item.title}
                    </Text>
                    <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                      Deleted {item.deletedAt ? new Date(item.deletedAt).toLocaleDateString() : ''}
                    </Text>
                  </View>
                  <IconButton
                    icon="restore"
                    onPress={async () => {
                      const restored = await notesService.restoreNote(item.id);
                      setSnackbarMessage(`Restored "${restored.title}".`);
                    }}
                    accessibilityLabel={`Restore ${item.title}`}
                  />
                  <IconButton
                    icon="delete-forever-outline"
                    iconColor={theme.colors.error}
                    onPress={() => setDeletingNote(item)}
                    accessibilityLabel={`Delete ${item.title} permanently`}
                  />
                </View>
              </Surface>
            )}
          />
        </View>
      )}

      <ConfirmDialog
        visible={deletingNote !== null}
        title="Delete permanently?"
        message={`"${deletingNote?.title ?? ''}" will be permanently removed from disk and cannot be recovered.`}
        confirmLabel="Delete permanently"
        destructive
        onDismiss={() => setDeletingNote(null)}
        onConfirm={async () => {
          if (deletingNote) {
            await notesService.permanentDeleteNote(deletingNote.id);
            setSnackbarMessage('Note permanently deleted.');
          }
        }}
      />

      <ConfirmDialog
        visible={emptyConfirmOpen}
        title="Empty Trash?"
        message={`Permanently delete all ${trashed.length} trashed notes? This cannot be undone.`}
        confirmLabel="Empty Trash"
        destructive
        onDismiss={() => setEmptyConfirmOpen(false)}
        onConfirm={async () => {
          const count = await notesService.emptyTrash();
          setSnackbarMessage(`Permanently deleted ${count} notes.`);
        }}
      />

      <Snackbar
        visible={snackbarMessage !== null}
        onDismiss={() => setSnackbarMessage(null)}
        duration={3000}
      >
        {snackbarMessage ?? ''}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listWrap: {
    flex: 1,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  card: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    paddingVertical: 8,
  },
  main: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontWeight: '600',
  },
});
