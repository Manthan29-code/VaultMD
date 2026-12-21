import { router, type Href } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Appbar, Button, Chip, Snackbar, Text, useTheme } from 'react-native-paper';
import { FolderPickerDialog } from '@/components/common/folder-picker-dialog';
import { MarkdownPreviewWebView } from '@/components/preview/markdown-preview-webview';
import {
  foldersService,
  importService,
  intentsService,
  type FolderTreeNode,
  type IncomingExternalDocument,
} from '@/services';
import { spacing } from '@/theme';

interface ExternalScreenProps {
  uri?: string;
}

export function ExternalScreen({ uri }: ExternalScreenProps) {
  const theme = useTheme();
  const [doc, setDoc] = useState<IncomingExternalDocument | null>(() =>
    uri ? null : intentsService.consumePendingDocument(),
  );
  const [loading, setLoading] = useState(Boolean(uri));
  const [error, setError] = useState<string | null>(null);
  const [folderPickerOpen, setFolderPickerOpen] = useState(false);
  const [folderTree, setFolderTree] = useState<FolderTreeNode[]>([]);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!uri) {
      return;
    }
    let cancelled = false;
    intentsService
      .readExternalUri(uri)
      .then((loaded) => {
        if (!cancelled) {
          setDoc(loaded);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to read external file.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [uri]);

  const handleImportIntoFolder = useCallback(
    async (folderId: string | null) => {
      if (!doc) return;
      try {
        const created = await importService.importMarkdownContent({
          content: doc.content,
          fileName: doc.fileName,
          folderId,
        });
        router.replace(`/note/${created.id}` as Href);
      } catch (err) {
        setSnackbarMessage(err instanceof Error ? err.message : 'Import failed.');
      }
    },
    [doc],
  );

  const previewId = useMemo(() => `external-${doc?.fileName ?? 'preview'}`, [doc?.fileName]);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header>
        <Appbar.BackAction onPress={() => router.replace('/')} />
        <Appbar.Content
          title={doc?.title ?? 'External File'}
          subtitle="Read Only (Quick View)"
        />
        {doc ? (
          <Button
            mode="contained-tonal"
            compact
            icon="file-import-outline"
            onPress={() => {
              setFolderTree(foldersService.getTree());
              setFolderPickerOpen(true);
            }}
            style={styles.importBtn}
          >
            Import
          </Button>
        ) : null}
      </Appbar.Header>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" />
        </View>
      ) : error || !doc ? (
        <View style={styles.centered}>
          <Text variant="titleMedium">Could not open file</Text>
          <Text
            variant="bodyMedium"
            selectable
            style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center' }}
          >
            {error ?? 'No external Markdown content was provided.'}
          </Text>
          <Button mode="contained" onPress={() => router.replace('/')}>
            Go to Vault
          </Button>
        </View>
      ) : (
        <View style={styles.container}>
          <View
            style={[
              styles.banner,
              {
                backgroundColor: theme.colors.elevation.level1,
                borderBottomColor: theme.colors.outlineVariant,
              },
            ]}
          >
            <Chip compact icon="eye-outline">
              Quick View (Read Only)
            </Chip>
            <Text
              variant="bodySmall"
              numberOfLines={1}
              style={{ color: theme.colors.onSurfaceVariant, flex: 1 }}
            >
              {doc.fileName}
            </Text>
          </View>

          <MarkdownPreviewWebView
            noteId={previewId}
            content={doc.content}
            loadRevision={1}
          />
        </View>
      )}

      <FolderPickerDialog
        visible={folderPickerOpen}
        title="Import into Folder"
        tree={folderTree}
        currentFolderId={null}
        onDismiss={() => setFolderPickerOpen(false)}
        onSelect={(folderId) => void handleImportIntoFolder(folderId)}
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
    gap: spacing.md,
  },
  importBtn: {
    marginRight: spacing.sm,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
