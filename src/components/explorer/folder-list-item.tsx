import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Divider,
  Icon,
  IconButton,
  Menu,
  Surface,
  Text,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';
import type { FolderRow } from '@/db/schema';
import { radius, spacing } from '@/theme';

interface FolderListItemProps {
  folder: FolderRow;
  subfolderCount: number;
  noteCount: number;
  onPress: (folder: FolderRow) => void;
  onTogglePin: (folder: FolderRow) => void;
  onCreateSubfolder: (parentId: string) => void;
  onRename: (folder: FolderRow) => void;
  onMove: (folder: FolderRow) => void;
  onDelete: (folder: FolderRow) => void;
}

export function FolderListItem({
  folder,
  subfolderCount,
  noteCount,
  onPress,
  onTogglePin,
  onCreateSubfolder,
  onRename,
  onMove,
  onDelete,
}: FolderListItemProps) {
  const theme = useTheme();
  const [menuVisible, setMenuVisible] = useState(false);

  const summaryParts: string[] = [];
  if (subfolderCount > 0) {
    summaryParts.push(`${subfolderCount} ${subfolderCount === 1 ? 'folder' : 'folders'}`);
  }
  summaryParts.push(`${noteCount} ${noteCount === 1 ? 'note' : 'notes'}`);

  return (
    <Surface
      elevation={1}
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.elevation.level2,
          borderColor: theme.colors.outlineVariant,
        },
      ]}
    >
      <TouchableRipple
        style={styles.ripple}
        onPress={() => onPress(folder)}
        onLongPress={() => setMenuVisible(true)}
        borderless
      >
        <View style={styles.row}>
          <View
            style={[
              styles.iconBox,
              { backgroundColor: theme.colors.primaryContainer },
            ]}
          >
            <Icon
              source="folder"
              size={22}
              color={theme.colors.onPrimaryContainer}
            />
          </View>

          <View style={styles.main}>
            <View style={styles.titleRow}>
              {folder.pinned ? (
                <Icon source="pin" size={15} color={theme.colors.primary} />
              ) : null}
              <Text variant="titleMedium" numberOfLines={1} style={styles.title}>
                {folder.name}
              </Text>
            </View>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {summaryParts.join(' • ')}
            </Text>
          </View>

          <Menu
            visible={menuVisible}
            onDismiss={() => setMenuVisible(false)}
            anchor={
              <IconButton
                icon="dots-vertical"
                size={20}
                onPress={() => setMenuVisible(true)}
                accessibilityLabel={`Options for folder ${folder.name}`}
              />
            }
          >
            <Menu.Item
              leadingIcon={folder.pinned ? 'pin-off-outline' : 'pin-outline'}
              title={folder.pinned ? 'Unpin folder' : 'Pin folder'}
              onPress={() => {
                setMenuVisible(false);
                onTogglePin(folder);
              }}
            />
            <Menu.Item
              leadingIcon="folder-plus-outline"
              title="New Subfolder"
              onPress={() => {
                setMenuVisible(false);
                onCreateSubfolder(folder.id);
              }}
            />
            <Menu.Item
              leadingIcon="pencil-outline"
              title="Rename"
              onPress={() => {
                setMenuVisible(false);
                onRename(folder);
              }}
            />
            <Menu.Item
              leadingIcon="folder-move-outline"
              title="Move"
              onPress={() => {
                setMenuVisible(false);
                onMove(folder);
              }}
            />
            <Divider />
            <Menu.Item
              leadingIcon="delete-outline"
              title="Delete"
              onPress={() => {
                setMenuVisible(false);
                onDelete(folder);
              }}
            />
          </Menu>
        </View>
      </TouchableRipple>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  ripple: {
    borderRadius: radius.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.sm,
    paddingRight: spacing.xs,
    paddingVertical: 10,
    gap: spacing.sm,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  main: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  title: {
    flex: 1,
    fontWeight: '600',
  },
});
