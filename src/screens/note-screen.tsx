import { useFocusEffect } from 'expo-router/react-navigation';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Appbar,
  Button,
  Chip,
  Divider,
  Menu,
  Snackbar,
  Text,
  useTheme,
} from 'react-native-paper';
import { FolderPickerDialog } from '@/components/common/folder-picker-dialog';
import { TextInputDialog } from '@/components/common/text-input-dialog';
import { MarkdownEditorWebView } from '@/components/editor/markdown-editor-webview';
import { MarkdownPreviewWebView } from '@/components/preview/markdown-preview-webview';
import type { NoteRow } from '@/db/schema';
import { foldersService, notesService, type FolderTreeNode } from '@/services';
import { spacing } from '@/theme';

const AUTOSAVE_DEBOUNCE_MS = 500;

type SaveState = 'saved' | 'unsaved' | 'saving' | 'error';
type NoteMode = 'edit' | 'preview';

interface NoteScreenProps {
  noteId: string;
}

export function NoteScreen({ noteId }: NoteScreenProps) {
  const theme = useTheme();

  const [note, setNote] = useState<NoteRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [missingError, setMissingError] = useState(false);

  const [mode, setMode] = useState<NoteMode>('edit');
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [loadRevision, setLoadRevision] = useState(1);
  const [initialViewContent, setInitialViewContent] = useState('');

  const [menuVisible, setMenuVisible] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [folderTree, setFolderTree] = useState<FolderTreeNode[]>([]);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  const draftRef = useRef('');
  const dirtyRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearDebounce = useCallback(() => {
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
  }, []);

  const flushSave = useCallback(async () => {
    clearDebounce();
    if (!dirtyRef.current) {
      await notesService.flushSaves(noteId);
      return;
    }

    const contentToSave = draftRef.current;
    dirtyRef.current = false;
    setSaveState('saving');
    try {
      await notesService.saveContent(noteId, contentToSave);
      setSaveState(dirtyRef.current ? 'unsaved' : 'saved');
    } catch (err) {
      dirtyRef.current = true;
      setSaveState('error');
      setSnackbarMessage(err instanceof Error ? err.message : 'Failed to save note.');
    }
  }, [clearDebounce, noteId]);

  const loadNoteAsync = useCallback(async () => {
    const row = notesService.getById(noteId);
    if (!row) {
      setNote(null);
      setLoading(false);
      return;
    }

    setNote(row);
    setFolderTree(foldersService.getTree());

    try {
      const content = await notesService.readContent(noteId);
      draftRef.current = content;
      dirtyRef.current = false;
      setInitialViewContent(content);
      setLoadRevision((rev) => rev + 1);
      setSaveState('saved');
      setMissingError(false);
    } catch {
      setMissingError(true);
    } finally {
      setLoading(false);
    }
  }, [noteId]);

  useEffect(() => {
    let cancelled = false;
    const row = notesService.getById(noteId);

    if (!row) {
      Promise.resolve().then(() => {
        if (!cancelled) {
          setNote(null);
          setLoading(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    notesService
      .readContent(noteId)
      .then((content) => {
        if (cancelled) return;
        setNote(row);
        setFolderTree(foldersService.getTree());
        draftRef.current = content;
        dirtyRef.current = false;
        setInitialViewContent(content);
        setLoadRevision((rev) => rev + 1);
        setSaveState('saved');
        setMissingError(false);
      })
      .catch(() => {
        if (cancelled) return;
        setNote(row);
        setFolderTree(foldersService.getTree());
        setMissingError(true);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [noteId]);

  // Flush pending autosave on backgrounding
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        void flushSave();
      }
    });
    return () => {
      subscription.remove();
    };
  }, [flushSave]);

  // Flush pending autosave when navigating away from this screen
  useFocusEffect(
    useCallback(() => {
      return () => {
        void flushSave();
      };
    }, [flushSave]),
  );

  const handleContentChange = useCallback(
    (nextContent: string) => {
      draftRef.current = nextContent;
      dirtyRef.current = true;
      setSaveState('unsaved');
      clearDebounce();
      debounceRef.current = setTimeout(() => {
        void flushSave();
      }, AUTOSAVE_DEBOUNCE_MS);
    },
    [clearDebounce, flushSave],
  );

  const handleToggleMode = useCallback(() => {
    setInitialViewContent(draftRef.current);
    setLoadRevision((rev) => rev + 1);
    setMode((prev) => (prev === 'edit' ? 'preview' : 'edit'));
  }, []);

  const handleBack = useCallback(async () => {
    await flushSave();
    router.back();
  }, [flushSave]);

  const handleRecreateMissingFile = useCallback(async () => {
    if (!note) return;
    const starter = `# ${note.title}\n\n`;
    await notesService.saveContent(note.id, starter);
    setLoading(true);
    setMissingError(false);
    await loadNoteAsync();
  }, [note, loadNoteAsync]);

  const saveLabel =
    saveState === 'saving'
      ? 'Saving…'
      : saveState === 'unsaved'
        ? 'Editing'
        : saveState === 'error'
          ? 'Save failed'
          : 'Saved';

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!note) {
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <Appbar.Header>
          <Appbar.BackAction onPress={() => router.back()} />
          <Appbar.Content title="Note not found" />
        </Appbar.Header>
        <View style={styles.centered}>
          <Text variant="bodyLarge">This note no longer exists.</Text>
          <Button mode="contained" onPress={() => router.back()} style={styles.retryBtn}>
            Back to Vault
          </Button>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header>
        <Appbar.BackAction onPress={() => void handleBack()} />
        <Appbar.Content title={note.title} subtitle={saveLabel} />
        <Chip
          compact
          icon={mode === 'edit' ? 'eye-outline' : 'pencil-outline'}
          onPress={handleToggleMode}
          style={styles.modeChip}
        >
          {mode === 'edit' ? 'Preview' : 'Edit'}
        </Chip>

        <Menu
          visible={menuVisible}
          onDismiss={() => setMenuVisible(false)}
          anchor={
            <Appbar.Action
              icon="dots-vertical"
              onPress={() => setMenuVisible(true)}
              accessibilityLabel="Note options"
            />
          }
        >
          <Menu.Item
            leadingIcon={note.pinned ? 'pin-off-outline' : 'pin-outline'}
            title={note.pinned ? 'Unpin' : 'Pin'}
            onPress={() => {
              setMenuVisible(false);
              const nextPinned = !note.pinned;
              notesService.setPinned(note.id, nextPinned);
              setNote({ ...note, pinned: nextPinned });
            }}
          />
          <Menu.Item
            leadingIcon="pencil-outline"
            title="Rename"
            onPress={() => {
              setMenuVisible(false);
              setRenameOpen(true);
            }}
          />
          <Menu.Item
            leadingIcon="folder-move-outline"
            title="Move to Folder"
            onPress={() => {
              setMenuVisible(false);
              setFolderTree(foldersService.getTree());
              setMoveOpen(true);
            }}
          />
          <Divider />
          <Menu.Item
            leadingIcon="content-save-outline"
            title="Save now"
            onPress={() => {
              setMenuVisible(false);
              void flushSave();
            }}
          />
        </Menu>
      </Appbar.Header>

      {missingError ? (
        <View style={styles.centered}>
          <Text variant="titleMedium">Markdown file missing on disk</Text>
          <Text
            variant="bodyMedium"
            style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center' }}
          >
            The database record exists, but vault_files/{note.id}.md could not be found.
          </Text>
          <Button
            mode="contained"
            onPress={() => void handleRecreateMissingFile()}
            style={styles.retryBtn}
          >
            Recreate empty file
          </Button>
        </View>
      ) : mode === 'edit' ? (
        <MarkdownEditorWebView
          noteId={note.id}
          content={initialViewContent}
          loadRevision={loadRevision}
          onContentChange={handleContentChange}
          onError={setSnackbarMessage}
        />
      ) : (
        <MarkdownPreviewWebView
          noteId={note.id}
          content={initialViewContent}
          loadRevision={loadRevision}
          onError={setSnackbarMessage}
        />
      )}

      <TextInputDialog
        visible={renameOpen}
        title="Rename Note"
        label="Title"
        initialValue={note.title}
        confirmLabel="Rename"
        onDismiss={() => setRenameOpen(false)}
        onConfirm={async (newTitle) => {
          await flushSave();
          const finalTitle = await notesService.renameNote(note.id, newTitle);
          setNote({ ...note, title: finalTitle });
        }}
      />

      <FolderPickerDialog
        visible={moveOpen}
        title="Move Note"
        tree={folderTree}
        currentFolderId={note.folderId}
        onDismiss={() => setMoveOpen(false)}
        onSelect={(folderId) => {
          notesService.moveToFolder(note.id, folderId);
          setNote({ ...note, folderId });
          setSnackbarMessage('Note moved.');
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
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.sm,
  },
  modeChip: {
    marginRight: spacing.xs,
  },
  retryBtn: {
    marginTop: spacing.sm,
  },
});
