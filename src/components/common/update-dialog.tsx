import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, Portal, Text, useTheme } from 'react-native-paper';
import { openUpdateDownload, type ReleaseUpdateInfo } from '@/services';
import { spacing } from '@/theme';

interface UpdateDialogProps {
  release: ReleaseUpdateInfo | null;
  onDismiss: () => void;
}

export function UpdateDialog({ release, onDismiss }: UpdateDialogProps) {
  const theme = useTheme();

  if (!release) {
    return null;
  }

  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss}>
        <Dialog.Title>Update Available</Dialog.Title>
        <Dialog.Content>
          <View
            style={[
              styles.versionBanner,
              { backgroundColor: theme.colors.secondaryContainer },
            ]}
          >
            <Text
              variant="labelLarge"
              style={{ color: theme.colors.onSecondaryContainer }}
            >
              v{release.currentVersion} → v{release.latestVersion}
            </Text>
          </View>

          <ScrollView style={styles.notesScroll}>
            <Text
              variant="bodyMedium"
              selectable
              style={{ color: theme.colors.onSurfaceVariant }}
            >
              {release.releaseNotes}
            </Text>
          </ScrollView>
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>Later</Button>
          <Button
            mode="contained"
            onPress={() => {
              onDismiss();
              void openUpdateDownload(release);
            }}
          >
            {release.hasApkAsset ? 'Download APK' : 'View Release'}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  versionBanner: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    marginBottom: spacing.sm,
  },
  notesScroll: {
    maxHeight: 240,
  },
});
