import * as Clipboard from 'expo-clipboard';
import { router, type Href, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Appbar,
  Button,
  Chip,
  Dialog,
  Divider,
  List,
  Menu,
  Portal,
  Snackbar,
  Text,
  useTheme,
} from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { DiagramKind } from '@/bridge';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { FolderPickerDialog } from '@/components/common/folder-picker-dialog';
import { InfoSheet } from '@/components/common/info-sheet';
import { OutlineSheet } from '@/components/common/outline-sheet';
import { TextInputDialog } from '@/components/common/text-input-dialog';
import { EditorToolbar, type EditorToolbarAction } from '@/components/editor/editor-toolbar';
import { FindReplaceBar } from '@/components/editor/find-replace-bar';
import {
  MarkdownEditorWebView,
  type MarkdownEditorHandle,
} from '@/components/editor/markdown-editor-webview';
import { NoteLinkPickerDialog } from '@/components/editor/note-link-picker-dialog';
import {
  MarkdownPreviewWebView,
  type MarkdownPreviewHandle,
} from '@/components/preview/markdown-preview-webview';
import type { NoteRow } from '@/db/schema';
import { computeNoteStats, extractHeadings, markdownToPlainText } from '@/markdown/stats';
import {
  assetsService,
  diagramSession,
  foldersService,
  getDefaultNoteMode,
  importService,
  notesService,
  pdfService,
  PermissionDeniedError,
  type FolderTreeNode,
} from '@/services';
import { buildPaperTheme, spacing, toWebViewTheme } from '@/theme';

const AUTOSAVE_DEBOUNCE_MS = 500;

const LIGHT_EXPORT_THEME = toWebViewTheme(buildPaperTheme(undefined, 'light'), 'light');

type SaveState = 'saved' | 'unsaved' | 'saving' | 'error';
type NoteMode = 'edit' | 'preview';

interface NoteScreenProps {
  noteId: string;
}

export function NoteScreen({ noteId }: NoteScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const editorRef = useRef<MarkdownEditorHandle | null>(null);
  const previewRef = useRef<MarkdownPreviewHandle | null>(null);
  const exportPreviewRef = useRef<MarkdownPreviewHandle | null>(null);

  const [note, setNote] = useState<NoteRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [missingError, setMissingError] = useState(false);

  const [mode, setMode] = useState<NoteMode>(getDefaultNoteMode);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [loadRevision, setLoadRevision] = useState(1);
  const [initialViewContent, setInitialViewContent] = useState('');
  const [previewAssets, setPreviewAssets] = useState<Record<string, string>>({});

  const [noteTags, setNoteTags] = useState<string[]>([]);
  const [backlinks, setBacklinks] = useState<NoteRow[]>([]);
  const [allActiveNotes, setAllActiveNotes] = useState<NoteRow[]>([]);

  const [menuVisible, setMenuVisible] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [trashConfirmOpen, setTrashConfirmOpen] = useState(false);
  const [backlinksOpen, setBacklinksOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [copyDialogOpen, setCopyDialogOpen] = useState(false);
  const [linkPickerOpen, setLinkPickerOpen] = useState(false);
  const [imageMenuOpen, setImageMenuOpen] = useState(false);
  const [permissionMessage, setPermissionMessage] = useState<string | null>(null);
  const [pendingCreateTitle, setPendingCreateTitle] = useState<string | null>(null);
  const [folderTree, setFolderTree] = useState<FolderTreeNode[]>([]);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  // Offscreen PDF export state (used when exporting while in Edit mode)
  const [exportingPdf, setExportingPdf] = useState(false);
  const [offscreenExportJob, setOffscreenExportJob] = useState<{
    content: string;
    assets: Record<string, string>;
    revision: number;
  } | null>(null);

  // Find & Replace state
  const [findBarVisible, setFindBarVisible] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [findCount, setFindCount] = useState(0);
  const [findCurrent, setFindCurrent] = useState(0);

  // Wikilink autocomplete state
  const [wikilinkQuery, setWikilinkQuery] = useState<string | null>(null);
  const [wikilinkRange, setWikilinkRange] = useState<{ from: number; to: number }>({
    from: 0,
    to: 0,
  });

  // Snapshot used when opening Outline / Info sheets
  const [sheetContentSnapshot, setSheetContentSnapshot] = useState('');

  const draftRef = useRef('');
  const dirtyRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearDebounce = useCallback(() => {
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
  }, []);

  const refreshMetadata = useCallback(() => {
    setNoteTags(notesService.getTagsForNote(noteId));
    setBacklinks(notesService.getBacklinks(noteId));
    setAllActiveNotes(notesService.listActive());
  }, [noteId]);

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
      refreshMetadata();
    } catch (err) {
      dirtyRef.current = true;
      setSaveState('error');
      setSnackbarMessage(err instanceof Error ? err.message : 'Failed to save note.');
    }
  }, [clearDebounce, noteId, refreshMetadata]);

  const loadNoteAsync = useCallback(async () => {
    const row = notesService.getById(noteId);
    if (!row) {
      setNote(null);
      setLoading(false);
      return;
    }

    setNote(row);
    setFolderTree(foldersService.getTree());
    refreshMetadata();

    try {
      const content = await notesService.readContent(noteId);
      const resolvedAssets = await assetsService.resolveAssetsForContent(content);
      draftRef.current = content;
      dirtyRef.current = false;
      setPreviewAssets(resolvedAssets);
      setInitialViewContent(content);
      setLoadRevision((rev) => rev + 1);
      setSaveState('saved');
      setMissingError(false);
    } catch {
      setMissingError(true);
    } finally {
      setLoading(false);
    }
  }, [noteId, refreshMetadata]);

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
      .then(async (content) => {
        const resolvedAssets = await assetsService.resolveAssetsForContent(content);
        if (cancelled) return;
        setNote(row);
        setFolderTree(foldersService.getTree());
        refreshMetadata();
        draftRef.current = content;
        dirtyRef.current = false;
        setPreviewAssets(resolvedAssets);
        setInitialViewContent(content);
        setMode(getDefaultNoteMode());
        setLoadRevision((rev) => rev + 1);
        setSaveState('saved');
        setMissingError(false);
      })
      .catch(() => {
        if (cancelled) return;
        setNote(row);
        setFolderTree(foldersService.getTree());
        refreshMetadata();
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
  }, [noteId, refreshMetadata]);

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
      refreshMetadata();
      return () => {
        void flushSave();
      };
    }, [flushSave, refreshMetadata]),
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

  const handleToggleMode = useCallback(async () => {
    if (mode === 'edit') {
      await flushSave();
      const resolved = await assetsService.resolveAssetsForContent(draftRef.current);
      setPreviewAssets(resolved);
      setFindBarVisible(false);
      setWikilinkQuery(null);
      setInitialViewContent(draftRef.current);
      setLoadRevision((rev) => rev + 1);
      setMode('preview');
    } else {
      setInitialViewContent(draftRef.current);
      setLoadRevision((rev) => rev + 1);
      setMode('edit');
    }
  }, [mode, flushSave]);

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

  const handleToolbarAction = useCallback((action: EditorToolbarAction) => {
    switch (action) {
      case 'heading':
        editorRef.current?.insert({ mode: 'cycleHeading' });
        break;
      case 'bold':
        editorRef.current?.insert({ mode: 'wrap', prefix: '**', suffix: '**', placeholder: 'bold' });
        break;
      case 'italic':
        editorRef.current?.insert({ mode: 'wrap', prefix: '*', suffix: '*', placeholder: 'italic' });
        break;
      case 'code':
        editorRef.current?.insert({ mode: 'wrap', prefix: '`', suffix: '`', placeholder: 'code' });
        break;
      case 'checklist':
        editorRef.current?.insert({ mode: 'linePrefix', prefix: '- [ ] ' });
        break;
      case 'table':
        editorRef.current?.insert({
          mode: 'text',
          text: '\n| Column 1 | Column 2 |\n| :--- | :--- |\n| Value 1 | Value 2 |\n',
        });
        break;
      case 'mermaid':
        editorRef.current?.insert({
          mode: 'text',
          text: '\n```mermaid\nflowchart TD\n  A[Start] --> B[End]\n```\n',
        });
        break;
      case 'image':
        setImageMenuOpen(true);
        break;
      case 'linkNote':
        setAllActiveNotes(notesService.listActive());
        setLinkPickerOpen(true);
        break;
    }
  }, []);

  const handleEmbedImage = useCallback(async (source: 'library' | 'camera') => {
    setImageMenuOpen(false);
    try {
      const embedded = await assetsService.pickOrCaptureImage(source);
      if (!embedded) return;
      editorRef.current?.insert({ mode: 'text', text: `\n${embedded.markdown}\n` });
    } catch (err) {
      if (err instanceof PermissionDeniedError) {
        setPermissionMessage(err.message);
      } else {
        setSnackbarMessage(err instanceof Error ? err.message : 'Could not embed image.');
      }
    }
  }, []);

  const handleSelectWikilink = useCallback(
    (title: string) => {
      editorRef.current?.insert({
        mode: 'replaceRange',
        from: wikilinkRange.from,
        to: wikilinkRange.to,
        text: `[[${title}]]`,
      });
      setWikilinkQuery(null);
    },
    [wikilinkRange],
  );

  const handleToggleTask = useCallback(
    async (line: number, checked: boolean) => {
      if (dirtyRef.current || saveState === 'saving' || notesService.hasPendingSave(noteId)) {
        setSnackbarMessage('Wait for the current save to finish before toggling tasks.');
        return;
      }

      const updated = await notesService.toggleChecklist(noteId, line, checked);
      if (updated === null) {
        return;
      }
      draftRef.current = updated;
      setInitialViewContent(updated);
      setLoadRevision((rev) => rev + 1);
      refreshMetadata();
    },
    [noteId, saveState, refreshMetadata],
  );

  const handleOpenNoteHref = useCallback((href: string) => {
    if (href.startsWith('note://')) {
      const targetId = href.slice('note://'.length);
      const target = notesService.getById(targetId);
      if (target && target.deletedAt === null) {
        router.push(`/note/${target.id}`);
      } else {
        setSnackbarMessage('Target note was not found or is in Trash.');
      }
      return;
    }

    if (href.startsWith('note-title://')) {
      const title = decodeURIComponent(href.slice('note-title://'.length));
      const target = notesService.getByTitle(title);
      if (target) {
        router.push(`/note/${target.id}`);
      } else {
        setPendingCreateTitle(title);
      }
    }
  }, []);

  const handleCopyCode = useCallback(async (code: string) => {
    await Clipboard.setStringAsync(code);
    setSnackbarMessage('Code copied to clipboard.');
  }, []);

  const handleOpenDiagram = useCallback(
    (payload: { kind: DiagramKind; source: string; svg?: string }) => {
      if (!note) return;
      diagramSession.set({
        noteId: note.id,
        noteTitle: note.title,
        kind: payload.kind,
        source: payload.source,
        svg: payload.svg,
      });
      router.push('/diagram' as Href);
    },
    [note],
  );

  const handleStartPdfExport = useCallback(async () => {
    if (!note || exportingPdf) return;
    await flushSave();
    setExportingPdf(true);
    setSnackbarMessage('Preparing PDF (rendering math & diagrams)…');

    if (mode === 'preview' && previewRef.current) {
      previewRef.current.prepareExport();
      return;
    }

    const resolvedAssets = await assetsService.resolveAssetsForContent(draftRef.current);
    setOffscreenExportJob({
      content: draftRef.current,
      assets: resolvedAssets,
      revision: Date.now(),
    });
  }, [note, exportingPdf, flushSave, mode]);

  const handleExportHtmlReady = useCallback(
    async (bodyHtml: string) => {
      setOffscreenExportJob(null);
      if (!note) {
        setExportingPdf(false);
        return;
      }

      try {
        await pdfService.exportHtmlToPdf(note.title, bodyHtml);
      } catch (err) {
        setSnackbarMessage(err instanceof Error ? err.message : 'PDF export failed.');
      } finally {
        setExportingPdf(false);
      }
    },
    [note],
  );

  const wikilinkSuggestions = useMemo(() => {
    if (wikilinkQuery === null) return [];
    const q = wikilinkQuery.trim().toLowerCase();
    return allActiveNotes
      .filter((n) => n.id !== noteId)
      .filter((n) => !q || n.title.toLowerCase().includes(q));
  }, [wikilinkQuery, allActiveNotes, noteId]);

  const outlineHeadings = useMemo(
    () => extractHeadings(sheetContentSnapshot),
    [sheetContentSnapshot],
  );

  const noteStats = useMemo(
    () => computeNoteStats(sheetContentSnapshot, backlinks.length),
    [sheetContentSnapshot, backlinks.length],
  );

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

        {mode === 'edit' && !missingError ? (
          <>
            <Appbar.Action
              icon="undo"
              onPress={() => editorRef.current?.undo()}
              accessibilityLabel="Undo"
              style={styles.compactHeaderAction}
            />
            <Appbar.Action
              icon="redo"
              onPress={() => editorRef.current?.redo()}
              accessibilityLabel="Redo"
              style={styles.compactHeaderAction}
            />
            <Appbar.Action
              icon="magnify"
              onPress={() => {
                setFindBarVisible((prev) => {
                  const next = !prev;
                  if (!next) {
                    editorRef.current?.find({ action: 'clear' });
                  }
                  return next;
                });
              }}
              accessibilityLabel="Find and replace"
              style={styles.compactHeaderAction}
            />
          </>
        ) : null}

        <Chip
          compact
          icon={mode === 'edit' ? 'eye-outline' : 'pencil-outline'}
          onPress={() => void handleToggleMode()}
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
              style={mode === 'edit' ? styles.editMenuAction : undefined}
            />
          }
        >
          <Menu.Item
            leadingIcon="format-list-bulleted"
            title="Outline"
            onPress={() => {
              setMenuVisible(false);
              setSheetContentSnapshot(draftRef.current);
              setOutlineOpen(true);
            }}
          />
          <Menu.Item
            leadingIcon="information-outline"
            title="Note Info"
            onPress={() => {
              setMenuVisible(false);
              refreshMetadata();
              setSheetContentSnapshot(draftRef.current);
              setInfoOpen(true);
            }}
          />
          <Menu.Item
            leadingIcon="link-variant"
            title={`Backlinks (${backlinks.length})`}
            onPress={() => {
              setMenuVisible(false);
              refreshMetadata();
              setBacklinksOpen(true);
            }}
          />
          <Divider />
          <Menu.Item
            leadingIcon="content-copy"
            title="Copy Whole Note"
            onPress={() => {
              setMenuVisible(false);
              setCopyDialogOpen(true);
            }}
          />
          <Menu.Item
            leadingIcon="file-export-outline"
            title="Export Markdown (.md)"
            disabled={missingError}
            onPress={() => {
              setMenuVisible(false);
              void importService.exportSingleNote(note.id).catch((err) => {
                setSnackbarMessage(err instanceof Error ? err.message : 'Export failed.');
              });
            }}
          />
          <Menu.Item
            leadingIcon="file-pdf-box"
            title="Export PDF"
            disabled={exportingPdf || missingError}
            onPress={() => {
              setMenuVisible(false);
              void handleStartPdfExport();
            }}
          />
          <Divider />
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
          <Menu.Item
            leadingIcon="content-save-outline"
            title="Save now"
            onPress={() => {
              setMenuVisible(false);
              void flushSave();
            }}
          />
          <Divider />
          <Menu.Item
            leadingIcon="delete-outline"
            title="Move to Trash"
            onPress={() => {
              setMenuVisible(false);
              setTrashConfirmOpen(true);
            }}
          />
        </Menu>
      </Appbar.Header>

      {noteTags.length > 0 ? (
        <View
          style={[
            styles.tagsStrip,
            { borderBottomColor: theme.colors.outlineVariant },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tagsScroll}
          >
            {noteTags.map((tag) => (
              <Chip key={tag} compact icon="pound">
                {tag}
              </Chip>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {mode === 'edit' && !missingError ? (
        <FindReplaceBar
          visible={findBarVisible}
          query={findQuery}
          replaceText={replaceText}
          matchCount={findCount}
          currentMatch={findCurrent}
          onChangeQuery={(next) => {
            setFindQuery(next);
            editorRef.current?.find({ action: 'query', query: next, replace: replaceText });
          }}
          onChangeReplace={(next) => {
            setReplaceText(next);
            editorRef.current?.find({ action: 'query', query: findQuery, replace: next });
          }}
          onPrev={() => editorRef.current?.find({ action: 'prev', query: findQuery, replace: replaceText })}
          onNext={() => editorRef.current?.find({ action: 'next', query: findQuery, replace: replaceText })}
          onReplaceOne={() =>
            editorRef.current?.find({ action: 'replace', query: findQuery, replace: replaceText })
          }
          onReplaceAll={() =>
            editorRef.current?.find({ action: 'replaceAll', query: findQuery, replace: replaceText })
          }
          onClose={() => {
            setFindBarVisible(false);
            editorRef.current?.find({ action: 'clear' });
          }}
        />
      ) : null}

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
        <KeyboardAvoidingView
          style={styles.container}
          behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined}
        >
          <MarkdownEditorWebView
            ref={editorRef}
            noteId={note.id}
            content={initialViewContent}
            loadRevision={loadRevision}
            onContentChange={handleContentChange}
            onFindResults={(count, current) => {
              setFindCount(count);
              setFindCurrent(current);
            }}
            onWikilinkSuggest={(q, from, to) => {
              setWikilinkQuery(q);
              setWikilinkRange({ from, to });
            }}
            onError={setSnackbarMessage}
          />
          <View style={{ paddingBottom: insets.bottom }}>
            <EditorToolbar
              wikilinkQuery={wikilinkQuery}
              suggestions={wikilinkSuggestions}
              onAction={handleToolbarAction}
              onSelectWikilink={handleSelectWikilink}
            />
          </View>
        </KeyboardAvoidingView>
      ) : (
        <MarkdownPreviewWebView
          ref={previewRef}
          noteId={note.id}
          content={initialViewContent}
          loadRevision={loadRevision}
          assets={previewAssets}
          onToggleTask={(line, checked) => void handleToggleTask(line, checked)}
          onOpenNoteHref={handleOpenNoteHref}
          onCopyCode={(code) => void handleCopyCode(code)}
          onOpenDiagram={handleOpenDiagram}
          onExportHtml={(html) => void handleExportHtmlReady(html)}
          onError={(errMsg) => {
            setExportingPdf(false);
            setOffscreenExportJob(null);
            setSnackbarMessage(errMsg);
          }}
        />
      )}

      {offscreenExportJob ? (
        <View style={styles.offscreenExport} pointerEvents="none">
          <MarkdownPreviewWebView
            ref={exportPreviewRef}
            noteId={note.id}
            content={offscreenExportJob.content}
            loadRevision={offscreenExportJob.revision}
            assets={offscreenExportJob.assets}
            themeOverride={LIGHT_EXPORT_THEME}
            onRenderDone={() => exportPreviewRef.current?.prepareExport()}
            onExportHtml={(html) => void handleExportHtmlReady(html)}
            onError={(errMsg) => {
              setOffscreenExportJob(null);
              setExportingPdf(false);
              setSnackbarMessage(errMsg);
            }}
          />
        </View>
      ) : null}

      <OutlineSheet
        visible={outlineOpen}
        headings={outlineHeadings}
        onDismiss={() => setOutlineOpen(false)}
        onSelectHeading={(heading) => {
          if (mode === 'edit') {
            editorRef.current?.scrollToHeading(heading.line);
          } else {
            previewRef.current?.scrollToHeading(heading.line);
          }
        }}
      />

      <InfoSheet
        visible={infoOpen}
        noteTitle={note.title}
        stats={noteStats}
        onDismiss={() => setInfoOpen(false)}
      />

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
          refreshMetadata();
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

      <NoteLinkPickerDialog
        visible={linkPickerOpen}
        notes={allActiveNotes}
        excludeNoteId={note.id}
        onDismiss={() => setLinkPickerOpen(false)}
        onSelectTitle={(title) => {
          editorRef.current?.insert({ mode: 'text', text: `[[${title}]]` });
        }}
      />

      <Portal>
        <Dialog visible={copyDialogOpen} onDismiss={() => setCopyDialogOpen(false)}>
          <Dialog.Title>Copy Whole Note</Dialog.Title>
          <Dialog.Content>
            <List.Item
              title="Copy Raw Markdown"
              description="Includes YAML frontmatter and Markdown syntax"
              left={(props) => <List.Icon {...props} icon="language-markdown-outline" />}
              onPress={async () => {
                setCopyDialogOpen(false);
                await Clipboard.setStringAsync(draftRef.current);
                setSnackbarMessage('Raw Markdown copied to clipboard.');
              }}
            />
            <List.Item
              title="Copy Plain Text"
              description="Strips Markdown formatting and frontmatter"
              left={(props) => <List.Icon {...props} icon="text" />}
              onPress={async () => {
                setCopyDialogOpen(false);
                await Clipboard.setStringAsync(markdownToPlainText(draftRef.current));
                setSnackbarMessage('Plain text copied to clipboard.');
              }}
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setCopyDialogOpen(false)}>Cancel</Button>
          </Dialog.Actions>
        </Dialog>

        <Dialog visible={imageMenuOpen} onDismiss={() => setImageMenuOpen(false)}>
          <Dialog.Title>Embed Image</Dialog.Title>
          <Dialog.Content>
            <List.Item
              title="Choose from Photo Library"
              left={(props) => <List.Icon {...props} icon="image-multiple-outline" />}
              onPress={() => void handleEmbedImage('library')}
            />
            <List.Item
              title="Take Photo with Camera"
              left={(props) => <List.Icon {...props} icon="camera-outline" />}
              onPress={() => void handleEmbedImage('camera')}
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setImageMenuOpen(false)}>Cancel</Button>
          </Dialog.Actions>
        </Dialog>

        <Dialog visible={backlinksOpen} onDismiss={() => setBacklinksOpen(false)}>
          <Dialog.Title>{`Backlinks (${backlinks.length})`}</Dialog.Title>
          <Dialog.ScrollArea style={styles.backlinksScrollArea}>
            <ScrollView>
              {backlinks.length === 0 ? (
                <Text
                  variant="bodyMedium"
                  style={[styles.emptyBacklinks, { color: theme.colors.onSurfaceVariant }]}
                >
                  {`No other notes link to "${note.title}" yet.`}
                </Text>
              ) : (
                backlinks.map((source) => (
                  <List.Item
                    key={source.id}
                    title={source.title}
                    left={(props) => <List.Icon {...props} icon="note-outline" />}
                    onPress={() => {
                      setBacklinksOpen(false);
                      router.push(`/note/${source.id}`);
                    }}
                  />
                ))
              )}
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setBacklinksOpen(false)}>Close</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <ConfirmDialog
        visible={trashConfirmOpen}
        title="Move note to Trash?"
        message={`"${note.title}" will be moved to Trash and hidden from search and backlinks.`}
        confirmLabel="Move to Trash"
        destructive
        onDismiss={() => setTrashConfirmOpen(false)}
        onConfirm={async () => {
          await notesService.softDeleteNote(note.id);
          router.back();
        }}
      />

      <ConfirmDialog
        visible={pendingCreateTitle !== null}
        title="Note does not exist"
        message={`Create a new note titled "${pendingCreateTitle ?? ''}"?`}
        confirmLabel="Create"
        onDismiss={() => setPendingCreateTitle(null)}
        onConfirm={async () => {
          if (!pendingCreateTitle) return;
          const created = await notesService.createNote({
            title: pendingCreateTitle,
            folderId: note.folderId,
          });
          router.push(`/note/${created.id}`);
        }}
      />

      <Portal>
        <Dialog visible={permissionMessage !== null} onDismiss={() => setPermissionMessage(null)}>
          <Dialog.Title>Permission Required</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">{permissionMessage ?? ''}</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setPermissionMessage(null)}>OK</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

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
  compactHeaderAction: {
    width: 34,
    marginHorizontal: 0,
  },
  editMenuAction: {
    marginRight: spacing.xs,
    marginLeft: 0,
    width: 36,
  },
  retryBtn: {
    marginTop: spacing.sm,
  },
  tagsStrip: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tagsScroll: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    gap: spacing.xs,
  },
  backlinksScrollArea: {
    maxHeight: 300,
    paddingHorizontal: 0,
  },
  emptyBacklinks: {
    padding: spacing.md,
  },
  offscreenExport: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
});
