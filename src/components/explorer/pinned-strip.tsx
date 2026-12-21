import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Icon, Surface, Text, TouchableRipple, useTheme } from 'react-native-paper';
import type { FolderRow } from '@/db/schema';
import { radius, spacing } from '@/theme';

interface PinnedStripProps {
  folders: FolderRow[];
  onOpenFolder: (folder: FolderRow) => void;
  onUnpinFolder: (folder: FolderRow) => void;
}

export function PinnedStrip({ folders, onOpenFolder, onUnpinFolder }: PinnedStripProps) {
  const theme = useTheme();

  if (folders.length === 0) {
    return null;
  }

  return (
    <View style={styles.wrapper}>
      <Text
        variant="labelMedium"
        style={[styles.label, { color: theme.colors.onSurfaceVariant }]}
      >
        PINNED FOLDERS
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {folders.map((folder) => (
          <Surface
            key={folder.id}
            elevation={1}
            style={[
              styles.card,
              {
                backgroundColor: theme.colors.secondaryContainer,
              },
            ]}
          >
            <TouchableRipple
              style={styles.cardTap}
              onPress={() => onOpenFolder(folder)}
              onLongPress={() => onUnpinFolder(folder)}
              borderless
            >
              <View style={styles.cardInner}>
                <Icon
                  source="folder"
                  size={15}
                  color={theme.colors.onSecondaryContainer}
                />
                <Text
                  variant="labelLarge"
                  numberOfLines={1}
                  style={[
                    styles.cardTitle,
                    { color: theme.colors.onSecondaryContainer },
                  ]}
                >
                  {folder.name}
                </Text>
                <Icon
                  source="pin"
                  size={13}
                  color={theme.colors.onSecondaryContainer}
                />
              </View>
            </TouchableRipple>
          </Surface>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  label: {
    paddingHorizontal: spacing.md,
    marginBottom: spacing.xs,
    fontWeight: '600',
    letterSpacing: 0.6,
  },
  scrollContent: {
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  card: {
    borderRadius: radius.md,
    maxWidth: 200,
  },
  cardTap: {
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  cardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardTitle: {
    flexShrink: 1,
    fontWeight: '600',
  },
});
