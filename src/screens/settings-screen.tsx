import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Appbar, Divider, List, RadioButton, Snackbar, Switch, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { FolderPickerDialog } from '@/components/common/folder-picker-dialog';
import { UpdateDialog } from '@/components/common/update-dialog';
import {
  assetsService,
  checkForAppUpdate,
  foldersService,
  getCurrentAppVersion,
  storageService,
  useAllowRemoteImages,
  useDefaultNoteMode,
  zipService,
  type FolderTreeNode,
  type ReleaseUpdateInfo,
  type UnusedAssetsPreview,
} from '@/services';
import { spacing, useAppTheme, type ThemePreference } from '@/theme';

const THEME_OPTIONS: { value: ThemePreference; title: string; description: string }[] = [
  {
    value: 'system',
    title: 'System Default',
    description: 'Follows device appearance and Android dynamic color',
  },
  {
    value: 'light',
    title: 'Light',
    description: 'Material 3 light surface palette',
  },
  {
    value: 'dark',
    title: 'Dark',
    description: 'Material 3 dark surface palette',
  },
  {
    value: 'oled',
    title: 'OLED Black',
    description: 'Pure #000000 background for OLED displays',
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SettingsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { preference, resolvedMode, setPreference } = useAppTheme();
  const [allowRemoteImages, setAllowRemoteImages] = useAllowRemoteImages();
  const [defaultNoteMode, setDefaultNoteMode] = useDefaultNoteMode();

  const [breakdown, setBreakdown] = useState(() => storageService.getStorageBreakdown());
  const [unusedPreview, setUnusedPreview] = useState<UnusedAssetsPreview | null>(null);
  const [folderExportOpen, setFolderExportOpen] = useState(false);
  const [folderTree, setFolderTree] = useState<FolderTreeNode[]>([]);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<ReleaseUpdateInfo | null>(null);
  const currentVersion = getCurrentAppVersion();

  const refreshBreakdown = useCallback(() => {
    setBreakdown(storageService.getStorageBreakdown());
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshBreakdown();
    }, [refreshBreakdown]),
  );

  const handleCheckUnusedImages = async () => {
    const preview = await assetsService.previewUnusedImages();
    if (preview.count === 0) {
      setSnackbarMessage('No unused images to clean.');
      return;
    }
    setUnusedPreview(preview);
  };

  const handleExportVaultZip = async (folderId?: string | null) => {
    if (busyMessage) return;
    setBusyMessage('Building ZIP backup…');
    try {
      await zipService.exportVaultZip(folderId);
    } catch (err) {
      setSnackbarMessage(err instanceof Error ? err.message : 'ZIP export failed.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleRestoreZip = async () => {
    if (busyMessage) return;
    setBusyMessage('Restoring ZIP backup…');
    try {
      const summary = await zipService.pickAndRestoreZip();
      if (!summary) return;
      refreshBreakdown();
      setSnackbarMessage(
        `Restored ${summary.importedNotes} notes (${summary.skippedIdentical} skipped, ${summary.copiedConflicts} copies, ${summary.importedAssets} images).`,
      );
    } catch (err) {
      setSnackbarMessage(err instanceof Error ? err.message : 'ZIP restore failed.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleCheckForUpdates = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const result = await checkForAppUpdate();
      if (result.status === 'update-available') {
        setAvailableUpdate(result.release);
      } else if (result.status === 'up-to-date') {
        setSnackbarMessage(`You're on the latest version (v${result.currentVersion}).`);
      } else {
        setSnackbarMessage('No releases published on GitHub yet.');
      }
    } catch (err) {
      setSnackbarMessage(
        err instanceof Error ? err.message : 'Could not check for updates.',
      );
    } finally {
      setCheckingUpdate(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content title="Settings" subtitle={busyMessage ?? undefined} />
      </Appbar.Header>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + spacing.lg },
        ]}
      >
        <List.Section>
          <List.Subheader>Appearance</List.Subheader>
          <RadioButton.Group
            value={preference}
            onValueChange={(value) => setPreference(value as ThemePreference)}
          >
            {THEME_OPTIONS.map((option) => (
              <List.Item
                key={option.value}
                title={option.title}
                description={option.description}
                onPress={() => setPreference(option.value)}
                right={() => <RadioButton value={option.value} />}
              />
            ))}
          </RadioButton.Group>
        </List.Section>

        <Divider />

        <List.Section>
          <List.Subheader>Editor</List.Subheader>
          <List.Item
            title="Open Notes in Edit Mode"
            description={
              defaultNoteMode === 'edit'
                ? 'On: files open in Edit mode by default'
                : 'Off: files open in Preview mode by default'
            }
            left={(props) => <List.Icon {...props} icon="file-edit-outline" />}
            onPress={() =>
              setDefaultNoteMode(defaultNoteMode === 'edit' ? 'preview' : 'edit')
            }
            right={() => (
              <Switch
                value={defaultNoteMode === 'edit'}
                onValueChange={(enabled) =>
                  setDefaultNoteMode(enabled ? 'edit' : 'preview')
                }
              />
            )}
          />
        </List.Section>

        <Divider />

        <List.Section>
          <List.Subheader>Backup & Restore</List.Subheader>
          <List.Item
            title="Export Vault Backup (ZIP)"
            description="All notes, folders, images, and manifest.json"
            left={(props) => <List.Icon {...props} icon="folder-zip-outline" />}
            disabled={busyMessage !== null}
            onPress={() => void handleExportVaultZip(null)}
          />
          <List.Item
            title="Export Folder (ZIP)"
            description="Export a single folder subtree with relative links & images"
            left={(props) => <List.Icon {...props} icon="folder-arrow-up-outline" />}
            disabled={busyMessage !== null}
            onPress={() => {
              setFolderTree(foldersService.getTree());
              setFolderExportOpen(true);
            }}
          />
          <List.Item
            title="Restore from ZIP Backup"
            description="Supports VaultMD backups and plain Markdown ZIP archives"
            left={(props) => <List.Icon {...props} icon="archive-arrow-down-outline" />}
            disabled={busyMessage !== null}
            onPress={() => void handleRestoreZip()}
          />
        </List.Section>

        <Divider />

        <List.Section>
          <List.Subheader>Storage Breakdown</List.Subheader>
          <List.Item
            title="Notes (vault_files)"
            description={`${breakdown.notesCount} files • ${formatBytes(breakdown.notesBytes)}`}
            left={(props) => <List.Icon {...props} icon="file-document-multiple-outline" />}
          />
          <List.Item
            title="Images (vault_assets)"
            description={`${breakdown.assetsCount} files • ${formatBytes(breakdown.assetsBytes)}`}
            left={(props) => <List.Icon {...props} icon="image-multiple-outline" />}
          />
          <List.Item
            title="Database (vault.db)"
            description={formatBytes(breakdown.databaseBytes)}
            left={(props) => <List.Icon {...props} icon="database-outline" />}
          />
          <List.Item
            title="Clean Unused Images"
            description="Remove images not referenced by active or trashed notes"
            left={(props) => <List.Icon {...props} icon="image-remove-outline" />}
            onPress={() => void handleCheckUnusedImages()}
          />
        </List.Section>

        <Divider />

        <List.Section>
          <List.Subheader>Privacy & Security</List.Subheader>
          <List.Item
            title="Load Public Images"
            description="Allow https:// and http:// images in note preview (off = offline-only)"
            left={(props) => <List.Icon {...props} icon="image-search-outline" />}
            onPress={() => setAllowRemoteImages(!allowRemoteImages)}
            right={() => (
              <Switch
                value={allowRemoteImages}
                onValueChange={setAllowRemoteImages}
              />
            )}
          />
          <List.Item
            title="Active Theme Mode"
            description={resolvedMode.toUpperCase()}
            left={(props) => <List.Icon {...props} icon="palette-outline" />}
          />
          <List.Item
            title="Offline & Backup Isolation"
            description="android.allowBackup is false. WebViews enforce strict CSP with zero script network access."
            left={(props) => <List.Icon {...props} icon="shield-check-outline" />}
          />
        </List.Section>

        <Divider />

        <List.Section>
          <List.Subheader>Updates</List.Subheader>
          <List.Item
            title="Check for Updates"
            description={
              checkingUpdate
                ? 'Checking GitHub Releases…'
                : `Installed version: v${currentVersion}`
            }
            left={(props) => <List.Icon {...props} icon="update" />}
            disabled={checkingUpdate}
            onPress={() => void handleCheckForUpdates()}
          />
        </List.Section>

        <Text
          variant="bodySmall"
          style={[styles.footerNote, { color: theme.colors.onSurfaceVariant }]}
        >
          VaultMD v{currentVersion} • Offline-First Markdown Vault
        </Text>
      </ScrollView>

      <UpdateDialog
        release={availableUpdate}
        onDismiss={() => setAvailableUpdate(null)}
      />

      <FolderPickerDialog
        visible={folderExportOpen}
        title="Select Folder to Export"
        tree={folderTree}
        currentFolderId={null}
        onDismiss={() => setFolderExportOpen(false)}
        onSelect={(folderId) => {
          void handleExportVaultZip(folderId);
        }}
      />

      <ConfirmDialog
        visible={unusedPreview !== null}
        title="Clean Unused Images?"
        message={`Found ${unusedPreview?.count ?? 0} unused ${
          unusedPreview?.count === 1 ? 'image' : 'images'
        } (${formatBytes(unusedPreview?.totalBytes ?? 0)}). Images referenced by trashed notes are kept.`}
        confirmLabel="Clean"
        destructive
        onDismiss={() => setUnusedPreview(null)}
        onConfirm={async () => {
          const result = await assetsService.cleanUnusedImages();
          refreshBreakdown();
          setSnackbarMessage(
            `Removed ${result.deletedCount} unused images (${formatBytes(result.freedBytes)} freed).`,
          );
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
  scrollContent: {
    paddingVertical: spacing.xs,
  },
  footerNote: {
    textAlign: 'center',
    marginTop: spacing.lg,
  },
});
