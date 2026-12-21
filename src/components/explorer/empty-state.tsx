import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { spacing } from '@/theme';

interface EmptyStateProps {
  isVaultEmpty: boolean;
  folderName?: string;
  onCreateNote: () => void;
  onImport: () => void;
}

export function EmptyState({
  isVaultEmpty,
  folderName,
  onCreateNote,
  onImport,
}: EmptyStateProps) {
  const theme = useTheme();

  return (
    <View style={styles.container}>
      <Icon
        source={isVaultEmpty ? 'notebook-outline' : 'folder-open-outline'}
        size={56}
        color={theme.colors.primary}
      />
      <Text variant="titleLarge" style={styles.title}>
        {isVaultEmpty ? 'Your Vault is empty' : `No notes in ${folderName ?? 'this folder'}`}
      </Text>
      <Text
        variant="bodyMedium"
        style={[styles.subtitle, { color: theme.colors.onSurfaceVariant }]}
      >
        {isVaultEmpty
          ? 'Create your first Markdown note or import existing .md files from your device.'
          : 'Create a note here or move existing notes into this location.'}
      </Text>
      <View style={styles.actions}>
        <Button mode="contained" icon="plus" onPress={onCreateNote}>
          New Note
        </Button>
        {isVaultEmpty ? (
          <Button mode="outlined" icon="file-import-outline" onPress={onImport}>
            Import .md
          </Button>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  title: {
    textAlign: 'center',
    fontWeight: '600',
    marginTop: spacing.xs,
  },
  subtitle: {
    textAlign: 'center',
    maxWidth: 320,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
});
