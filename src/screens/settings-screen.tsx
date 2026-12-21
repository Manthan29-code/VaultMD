import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Appbar, Divider, List, RadioButton, Snackbar, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { assetsService, type UnusedAssetsPreview } from '@/services';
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

  const [unusedPreview, setUnusedPreview] = useState<UnusedAssetsPreview | null>(null);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  const handleCheckUnusedImages = async () => {
    const preview = await assetsService.previewUnusedImages();
    if (preview.count === 0) {
      setSnackbarMessage('No unused images to clean.');
      return;
    }
    setUnusedPreview(preview);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content title="Settings" />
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
          <List.Subheader>Vault Storage & Privacy</List.Subheader>
          <List.Item
            title="Clean Unused Images"
            description="Remove images not referenced by active or trashed notes"
            left={(props) => <List.Icon {...props} icon="image-remove-outline" />}
            onPress={() => void handleCheckUnusedImages()}
          />
          <List.Item
            title="Active Theme Mode"
            description={resolvedMode.toUpperCase()}
            left={(props) => <List.Icon {...props} icon="palette-outline" />}
          />
          <List.Item
            title="Local-First Storage"
            description="Notes are stored as .md files in app documents with SQLite index in vault.db."
            left={(props) => <List.Icon {...props} icon="database-lock-outline" />}
          />
          <List.Item
            title="WebView Isolation"
            description="Strict Content Security Policy active. No network requests from note content."
            left={(props) => <List.Icon {...props} icon="shield-check-outline" />}
          />
        </List.Section>

        <Text
          variant="bodySmall"
          style={[styles.footerNote, { color: theme.colors.onSurfaceVariant }]}
        >
          VaultMD • Editing & Knowledge Features (Part 2)
        </Text>
      </ScrollView>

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
