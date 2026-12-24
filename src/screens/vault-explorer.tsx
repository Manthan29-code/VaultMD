import { FlashList } from '@shopify/flash-list';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, PanResponder, StyleSheet, View } from 'react-native';
import { Appbar, Chip, FAB, Portal, Snackbar, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { FolderPickerDialog } from '@/components/common/folder-picker-dialog';
import { TextInputDialog } from '@/components/common/text-input-dialog';
import { EmptyState } from '@/components/explorer/empty-state';
import { FolderListItem } from '@/components/explorer/folder-list-item';
import { NoteListItem } from '@/components/explorer/note-list-item';
import { VaultDrawer, type ExplorerLocation } from '@/components/explorer/vault-drawer';
import type { FolderRow, NoteRow } from '@/db/schema';
import type { TagCount } from '@/repositories';
import {
  foldersService,
  importService,
  notesService,
  subscribeVaultChanged,
  type FolderTreeNode,
} from '@/services';
import { spacing } from '@/theme';

type ExplorerFilter = 'all' | 'folders' | 'files';

type ExplorerListEntry =
  | { kind: 'folder'; folder: FolderRow }
  | { kind: 'note'; note: NoteRow };

export function VaultExplorerScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();

  // `null` = Root / "All Folders" (shows root folders + root .md files together)
  const [selectedLocation, setSelectedLocation] = useState<ExplorerLocation>(null);
  const [filter, setFilter] = useState<ExplorerFilter>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);

  const [allNotes, setAllNotes] = useState<NoteRow[]>([]);
  const [pinnedFolders, setPinnedFolders] = useState<FolderRow[]>([]);
  const [trashedCount, setTrashedCount] = useState(0);
  const [folders, setFolders] = useState<FolderRow[]>([]);
  const [folderTree, setFolderTree] = useState<FolderTreeNode[]>([]);
  const [allTags, setAllTags] = useState<TagCount[]>([]);
  const [noteTagMap, setNoteTagMap] = useState<Map<string, string[]>>(() => new Map());

  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  // Dialog states
  const [createFolderParentId, setCreateFolderParentId] = useState<string | null | undefined>(
    undefined,
  );
  const [renamingFolder, setRenamingFolder] = useState<FolderRow | null>(null);
  const [movingFolder, setMovingFolder] = useState<FolderRow | null>(null);
  const [deletingFolder, setDeletingFolder] = useState<FolderRow | null>(null);

  const [renamingNote, setRenamingNote] = useState<NoteRow | null>(null);
  const [movingNote, setMovingNote] = useState<NoteRow | null>(null);

  const refreshVault = useCallback(() => {
    setAllNotes(notesService.listActive());
    setPinnedFolders(foldersService.listPinned());
    setTrashedCount(notesService.listTrashed().length);
    setFolders(foldersService.listAll());
    setFolderTree(foldersService.getTree());
    setAllTags(notesService.listAllActiveTags());
    setNoteTagMap(notesService.listNoteTagMap());
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshVault();
    }, [refreshVault]),
  );

  useEffect(() => {
    const unsubscribe = subscribeVaultChanged(refreshVault);
    return unsubscribe;
  }, [refreshVault]);

  const folderById = useMemo(
    () => new Map(folders.map((f) => [f.id, f])),
    [folders],
  );

  const subfolderCountById = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of folders) {
      if (f.parentId) {
        counts.set(f.parentId, (counts.get(f.parentId) ?? 0) + 1);
      }
    }
    return counts;
  }, [folders]);

  const noteCountByFolderId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of allNotes) {
      if (n.folderId) {
        counts.set(n.folderId, (counts.get(n.folderId) ?? 0) + 1);
      }
    }
    return counts;
  }, [allNotes]);

  const currentFolder =
    selectedLocation !== null && selectedLocation !== 'all'
      ? folderById.get(selectedLocation) ?? null
      : null;

  const visibleFolders = useMemo(() => {
    if (selectedTag !== null || selectedLocation === 'all') {
      return [];
    }
    const parentTarget = selectedLocation === null ? null : selectedLocation;
    return folders.filter((f) => (f.parentId ?? null) === parentTarget);
  }, [folders, selectedLocation, selectedTag]);

  const visibleNotes = useMemo(() => {
    let base = allNotes;
    if (selectedTag !== null) {
      base = base.filter((n) => noteTagMap.get(n.id)?.includes(selectedTag));
    } else if (selectedLocation === null) {
      base = base.filter((n) => n.folderId === null);
    } else if (selectedLocation !== 'all') {
      base = base.filter((n) => n.folderId === selectedLocation);
    }
    return base;
  }, [allNotes, selectedLocation, selectedTag, noteTagMap]);

  const explorerEntries = useMemo<ExplorerListEntry[]>(() => {
    const items: ExplorerListEntry[] = [];
    if (filter === 'all' || filter === 'folders') {
      for (const folder of visibleFolders) {
        items.push({ kind: 'folder', folder });
      }
    }
    if (filter === 'all' || filter === 'files') {
      for (const note of visibleNotes) {
        items.push({ kind: 'note', note });
      }
    }
    return items;
  }, [filter, visibleFolders, visibleNotes]);

  const activeFolderIdForCreate =
    selectedLocation === 'all' || selectedLocation === null ? null : selectedLocation;

  const headerTitle = useMemo(() => {
    if (selectedTag !== null) return `#${selectedTag}`;
    if (selectedLocation === 'all') return 'All Notes';
    if (selectedLocation === null) return 'All Folders';
    return folderById.get(selectedLocation)?.name ?? 'Folder';
  }, [selectedLocation, selectedTag, folderById]);

  const headerSubtitle = useMemo(() => {
    if (selectedTag !== null || selectedLocation === 'all' || selectedLocation === null) {
      return undefined;
    }
    const chain: string[] = [];
    const visited = new Set<string>();
    let current: string | null = selectedLocation;

    while (current && !visited.has(current)) {
      visited.add(current);
      const folder = folderById.get(current);
      if (!folder) break;
      chain.unshift(folder.name);
      current = folder.parentId;
    }

    if (chain.length <= 1) return undefined;
    return chain.slice(0, -1).join(' / ');
  }, [selectedLocation, selectedTag, folderById]);

  const handleCreateNote = useCallback(async () => {
    try {
      const created = await notesService.createNote({
        folderId: activeFolderIdForCreate,
      });
      router.push(`/note/${created.id}`);
    } catch (err) {
      setSnackbarMessage(err instanceof Error ? err.message : 'Failed to create note.');
    }
  }, [activeFolderIdForCreate]);

  const handleImportNotes = useCallback(async () => {
    try {
      const result = await importService.pickAndImportNotes(activeFolderIdForCreate);
      if (!result) return;
      if (result.imported.length > 0) {
        setSnackbarMessage(
          `Imported ${result.imported.length} ${result.imported.length === 1 ? 'note' : 'notes'}.`,
        );
      } else {
        setSnackbarMessage('No supported Markdown or text files were imported.');
      }
    } catch (err) {
      setSnackbarMessage(err instanceof Error ? err.message : 'Import failed.');
    }
  }, [activeFolderIdForCreate]);

  const openNote = useCallback((note: NoteRow) => {
    router.push(`/note/${note.id}`);
  }, []);

  const handleTogglePinFolder = useCallback((folder: FolderRow) => {
    foldersService.setPinned(folder.id, !folder.pinned);
  }, []);

  const handleTrashNote = useCallback(async (note: NoteRow) => {
    await notesService.softDeleteNote(note.id);
    setSnackbarMessage(`Moved "${note.title}" to Trash.`);
  }, []);

  const showFilterChips = selectedTag === null && selectedLocation !== 'all';

  const canGoBackInExplorer =
    fabOpen ||
    drawerOpen ||
    selectedTag !== null ||
    currentFolder !== null ||
    selectedLocation === 'all';

  const handleNavigateBack = useCallback((): boolean => {
    if (fabOpen) {
      setFabOpen(false);
      return true;
    }
    if (drawerOpen) {
      setDrawerOpen(false);
      return true;
    }
    if (selectedTag !== null) {
      setSelectedTag(null);
      return true;
    }
    if (currentFolder) {
      setSelectedLocation(currentFolder.parentId ?? null);
      return true;
    }
    if (selectedLocation === 'all') {
      setSelectedLocation(null);
      return true;
    }
    return false;
  }, [fabOpen, drawerOpen, selectedTag, currentFolder, selectedLocation]);

  useEffect(() => {
    if (!isFocused) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', handleNavigateBack);
    return () => subscription.remove();
  }, [isFocused, handleNavigateBack]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gestureState) => {
          if (!canGoBackInExplorer) return false;
          return (
            gestureState.dx > 20 &&
            gestureState.dx > Math.abs(gestureState.dy) * 1.5
          );
        },
        onPanResponderRelease: (_evt, gestureState) => {
          if (
            canGoBackInExplorer &&
            gestureState.dx > 60 &&
            gestureState.dx > Math.abs(gestureState.dy) * 1.5
          ) {
            handleNavigateBack();
          }
        },
      }),
    [canGoBackInExplorer, handleNavigateBack],
  );

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      {...panResponder.panHandlers}
    >
      <Appbar.Header>
        {currentFolder ? (
          <Appbar.BackAction
            onPress={() => setSelectedLocation(currentFolder.parentId ?? null)}
            accessibilityLabel="Back to parent folder"
          />
        ) : (
          <Appbar.Action
            icon="menu"
            onPress={() => setDrawerOpen(true)}
            accessibilityLabel="Open navigation drawer"
          />
        )}
        <Appbar.Content title={headerTitle} subtitle={headerSubtitle} />
        <Appbar.Action
          icon="magnify"
          onPress={() => router.push('/search')}
          accessibilityLabel="Search notes"
        />
        <Appbar.Action
          icon="cog-outline"
          onPress={() => router.push('/settings')}
          accessibilityLabel="Open settings"
        />
      </Appbar.Header>

      {selectedTag !== null ? (
        <View style={styles.filterBanner}>
          <Chip
            icon="pound"
            onClose={() => setSelectedTag(null)}
            onPress={() => setSelectedTag(null)}
          >
            Filtering by #{selectedTag}
          </Chip>
        </View>
      ) : null}

      {showFilterChips ? (
        <View style={styles.filterRow}>
          <Chip
            compact
            selected={filter === 'all'}
            onPress={() => setFilter('all')}
          >
            All
          </Chip>
          <Chip
            compact
            icon="folder-outline"
            selected={filter === 'folders'}
            onPress={() => setFilter('folders')}
          >
            {`Folders (${visibleFolders.length})`}
          </Chip>
          <Chip
            compact
            icon="file-document-outline"
            selected={filter === 'files'}
            onPress={() => setFilter('files')}
          >
            {`Files (${visibleNotes.length})`}
          </Chip>
        </View>
      ) : null}

      {explorerEntries.length === 0 ? (
        <EmptyState
          isVaultEmpty={allNotes.length === 0 && folders.length === 0}
          folderName={
            selectedTag !== null
              ? `#${selectedTag}`
              : selectedLocation === 'all' || selectedLocation === null
                ? undefined
                : headerTitle
          }
          onCreateNote={handleCreateNote}
          onImport={handleImportNotes}
        />
      ) : (
        <View style={styles.listWrapper}>
          <FlashList
            data={explorerEntries}
            keyExtractor={(item) =>
              item.kind === 'folder' ? `folder:${item.folder.id}` : `note:${item.note.id}`
            }
            contentContainerStyle={{
              paddingTop: 4,
              paddingBottom: insets.bottom + 96,
            }}
            renderItem={({ item }) =>
              item.kind === 'folder' ? (
                <FolderListItem
                  folder={item.folder}
                  subfolderCount={subfolderCountById.get(item.folder.id) ?? 0}
                  noteCount={noteCountByFolderId.get(item.folder.id) ?? 0}
                  onPress={(folder) => {
                    setSelectedTag(null);
                    setSelectedLocation(folder.id);
                  }}
                  onTogglePin={handleTogglePinFolder}
                  onCreateSubfolder={(parentId) => setCreateFolderParentId(parentId)}
                  onRename={setRenamingFolder}
                  onMove={setMovingFolder}
                  onDelete={setDeletingFolder}
                />
              ) : (
                <NoteListItem
                  note={item.note}
                  folderName={
                    (selectedLocation === 'all' || selectedTag !== null) && item.note.folderId
                      ? folderById.get(item.note.folderId)?.name
                      : undefined
                  }
                  tags={noteTagMap.get(item.note.id)}
                  onPress={openNote}
                  onPressTag={(tag) => setSelectedTag((prev) => (prev === tag ? null : tag))}
                  onRename={setRenamingNote}
                  onMove={setMovingNote}
                  onDelete={(target) => void handleTrashNote(target)}
                />
              )
            }
          />
        </View>
      )}

      <VaultDrawer
        visible={drawerOpen}
        selectedLocation={selectedLocation}
        selectedTag={selectedTag}
        totalNotesCount={allNotes.length}
        trashedCount={trashedCount}
        pinnedFolders={pinnedFolders}
        folderTree={folderTree}
        tags={allTags}
        onClose={() => setDrawerOpen(false)}
        onSelectLocation={setSelectedLocation}
        onSelectTag={setSelectedTag}
        onTogglePinFolder={handleTogglePinFolder}
        onCreateFolder={(parentId) => setCreateFolderParentId(parentId)}
        onRenameFolder={setRenamingFolder}
        onMoveFolder={setMovingFolder}
        onDeleteFolder={setDeletingFolder}
        onOpenTrash={() => router.push('/trash')}
        onOpenSettings={() => router.push('/settings')}
      />

      <Portal>
        <FAB.Group
          open={fabOpen}
          visible={isFocused && !drawerOpen}
          icon={fabOpen ? 'close' : 'plus'}
          actions={[
            {
              icon: 'file-import-outline',
              label: 'Import',
              onPress: () => {
                void handleImportNotes();
              },
            },
            {
              icon: 'folder-plus-outline',
              label: 'New Folder',
              onPress: () => setCreateFolderParentId(activeFolderIdForCreate),
            },
            {
              icon: 'note-plus-outline',
              label: 'New Note',
              onPress: () => {
                void handleCreateNote();
              },
            },
          ]}
          onStateChange={({ open }) => setFabOpen(open)}
          style={{ paddingBottom: insets.bottom }}
        />
      </Portal>

      <TextInputDialog
        visible={createFolderParentId !== undefined}
        title={createFolderParentId ? 'New Subfolder' : 'New Folder'}
        label="Folder name"
        confirmLabel="Create"
        onDismiss={() => setCreateFolderParentId(undefined)}
        onConfirm={(name) => {
          foldersService.createFolder(name, createFolderParentId ?? null);
          setSelectedTag(null);
        }}
      />

      <TextInputDialog
        visible={renamingFolder !== null}
        title="Rename Folder"
        label="Folder name"
        initialValue={renamingFolder?.name ?? ''}
        confirmLabel="Rename"
        onDismiss={() => setRenamingFolder(null)}
        onConfirm={(name) => {
          if (renamingFolder) {
            foldersService.renameFolder(renamingFolder.id, name);
          }
        }}
      />

      <FolderPickerDialog
        visible={movingFolder !== null}
        title={`Move "${movingFolder?.name ?? ''}"`}
        tree={folderTree}
        currentFolderId={movingFolder?.parentId ?? null}
        disabledFolderIds={movingFolder ? new Set([movingFolder.id]) : undefined}
        onDismiss={() => setMovingFolder(null)}
        onSelect={(targetParentId) => {
          if (!movingFolder) return;
          try {
            foldersService.moveFolder(movingFolder.id, targetParentId);
          } catch (err) {
            setSnackbarMessage(err instanceof Error ? err.message : 'Cannot move folder.');
          }
        }}
      />

      <ConfirmDialog
        visible={deletingFolder !== null}
        title="Delete folder?"
        message={`Delete "${deletingFolder?.name ?? ''}" and its subfolders? Notes inside will be moved to Trash.`}
        confirmLabel="Delete"
        destructive
        onDismiss={() => setDeletingFolder(null)}
        onConfirm={() => {
          if (!deletingFolder) return;
          if (selectedLocation === deletingFolder.id) {
            setSelectedLocation(deletingFolder.parentId ?? null);
          }
          foldersService.deleteFolder(deletingFolder.id);
          setSnackbarMessage('Folder deleted and its notes moved to Trash.');
        }}
      />

      <TextInputDialog
        visible={renamingNote !== null}
        title="Rename Note"
        label="Note title"
        initialValue={renamingNote?.title ?? ''}
        confirmLabel="Rename"
        onDismiss={() => setRenamingNote(null)}
        onConfirm={async (title) => {
          if (renamingNote) {
            await notesService.renameNote(renamingNote.id, title);
          }
        }}
      />

      <FolderPickerDialog
        visible={movingNote !== null}
        title={`Move "${movingNote?.title ?? ''}"`}
        tree={folderTree}
        currentFolderId={movingNote?.folderId ?? null}
        onDismiss={() => setMovingNote(null)}
        onSelect={(folderId) => {
          if (movingNote) {
            notesService.moveToFolder(movingNote.id, folderId);
          }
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
  listWrapper: {
    flex: 1,
  },
  filterBanner: {
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.xs,
  },
});
