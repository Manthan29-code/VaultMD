import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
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
import type { NoteRow } from '@/db/schema';
import { radius, spacing } from '@/theme';

interface NoteListItemProps {
  note: NoteRow;
  folderName?: string;
  tags?: string[];
  onPress: (note: NoteRow) => void;
  onPressTag?: (tag: string) => void;
  onTogglePin: (note: NoteRow) => void;
  onRename: (note: NoteRow) => void;
  onMove: (note: NoteRow) => void;
  onDelete: (note: NoteRow) => void;
}

function formatUpdatedAt(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

export function NoteListItem({
  note,
  folderName,
  tags,
  onPress,
  onPressTag,
  onTogglePin,
  onRename,
  onMove,
  onDelete,
}: NoteListItemProps) {
  const theme = useTheme();
  const [menuVisible, setMenuVisible] = useState(false);

  return (
    <Surface
      elevation={1}
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.elevation.level1,
          borderColor: note.missingFile ? theme.colors.error : theme.colors.outlineVariant,
        },
      ]}
    >
      <TouchableRipple
        style={styles.ripple}
        onPress={() => onPress(note)}
        onLongPress={() => setMenuVisible(true)}
        borderless
      >
        <View style={styles.row}>
          <View style={styles.main}>
            <View style={styles.titleRow}>
              {note.pinned ? (
                <Icon source="pin" size={16} color={theme.colors.primary} />
              ) : null}
              {note.missingFile ? (
                <Icon source="alert-circle-outline" size={16} color={theme.colors.error} />
              ) : null}
              <Text variant="titleMedium" numberOfLines={1} style={styles.title}>
                {note.title}
              </Text>
            </View>

            <View style={styles.metaRow}>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {formatUpdatedAt(note.updatedAt)}
              </Text>
              {folderName ? (
                <View
                  style={[
                    styles.folderBadge,
                    { backgroundColor: theme.colors.surfaceVariant },
                  ]}
                >
                  <Icon
                    source="folder-outline"
                    size={12}
                    color={theme.colors.onSurfaceVariant}
                  />
                  <Text
                    variant="labelSmall"
                    numberOfLines={1}
                    style={{ color: theme.colors.onSurfaceVariant }}
                  >
                    {folderName}
                  </Text>
                </View>
              ) : null}
              {note.missingFile ? (
                <Text variant="labelSmall" style={{ color: theme.colors.error }}>
                  Missing file
                </Text>
              ) : null}
            </View>

            {tags && tags.length > 0 ? (
              <View style={styles.tagsRow}>
                {tags.slice(0, 5).map((tag) => (
                  <Pressable
                    key={tag}
                    onPress={() => onPressTag?.(tag)}
                    style={[
                      styles.tagPill,
                      { backgroundColor: theme.colors.secondaryContainer },
                    ]}
                  >
                    <Text
                      variant="labelSmall"
                      style={{ color: theme.colors.onSecondaryContainer }}
                    >
                      #{tag}
                    </Text>
                  </Pressable>
                ))}
                {tags.length > 5 ? (
                  <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                    +{tags.length - 5}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>

          <Menu
            visible={menuVisible}
            onDismiss={() => setMenuVisible(false)}
            anchor={
              <IconButton
                icon="dots-vertical"
                size={20}
                onPress={() => setMenuVisible(true)}
                accessibilityLabel={`Actions for ${note.title}`}
              />
            }
          >
            <Menu.Item
              leadingIcon={note.pinned ? 'pin-off-outline' : 'pin-outline'}
              title={note.pinned ? 'Unpin' : 'Pin'}
              onPress={() => {
                setMenuVisible(false);
                onTogglePin(note);
              }}
            />
            <Menu.Item
              leadingIcon="pencil-outline"
              title="Rename"
              onPress={() => {
                setMenuVisible(false);
                onRename(note);
              }}
            />
            <Menu.Item
              leadingIcon="folder-move-outline"
              title="Move"
              onPress={() => {
                setMenuVisible(false);
                onMove(note);
              }}
            />
            <Divider />
            <Menu.Item
              leadingIcon="delete-outline"
              title="Move to Trash"
              onPress={() => {
                setMenuVisible(false);
                onDelete(note);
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
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    paddingVertical: 10,
  },
  main: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    flex: 1,
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  folderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  tagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  tagPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
});
