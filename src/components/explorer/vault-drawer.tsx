import React, { useCallback, useEffect, useState } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  Divider,
  Icon,
  IconButton,
  Menu,
  Portal,
  Surface,
  Text,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { FolderRow } from '@/db/schema';
import type { TagCount } from '@/repositories';
import type { FolderTreeNode } from '@/services';
import { motion, radius, spacing } from '@/theme';

export type ExplorerLocation = 'all' | string | null;

interface VaultDrawerProps {
  visible: boolean;
  selectedLocation: ExplorerLocation;
  selectedTag: string | null;
  totalNotesCount: number;
  trashedCount: number;
  folderTree: FolderTreeNode[];
  tags: TagCount[];
  onClose: () => void;
  onSelectLocation: (location: ExplorerLocation) => void;
  onSelectTag: (tag: string | null) => void;
  onCreateFolder: (parentId: string | null) => void;
  onRenameFolder: (folder: FolderRow) => void;
  onMoveFolder: (folder: FolderRow) => void;
  onDeleteFolder: (folder: FolderRow) => void;
  onOpenTrash: () => void;
  onOpenSettings: () => void;
}

interface FolderNodeItemProps {
  node: FolderTreeNode;
  depth: number;
  selectedLocation: ExplorerLocation;
  expandedIds: Set<string>;
  onToggleExpand: (id: string) => void;
  onSelectFolder: (id: string) => void;
  onCreateSubfolder: (parentId: string) => void;
  onRenameFolder: (folder: FolderRow) => void;
  onMoveFolder: (folder: FolderRow) => void;
  onDeleteFolder: (folder: FolderRow) => void;
}

function FolderNodeItem({
  node,
  depth,
  selectedLocation,
  expandedIds,
  onToggleExpand,
  onSelectFolder,
  onCreateSubfolder,
  onRenameFolder,
  onMoveFolder,
  onDeleteFolder,
}: FolderNodeItemProps) {
  const theme = useTheme();
  const [menuVisible, setMenuVisible] = useState(false);
  const isSelected = selectedLocation === node.folder.id;
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(node.folder.id);

  return (
    <View>
      <View
        style={[
          styles.drawerItemRow,
          {
            paddingLeft: spacing.sm + depth * 16,
            backgroundColor: isSelected ? theme.colors.secondaryContainer : 'transparent',
          },
        ]}
      >
        {hasChildren ? (
          <IconButton
            icon={isExpanded ? 'chevron-down' : 'chevron-right'}
            size={18}
            onPress={() => onToggleExpand(node.folder.id)}
            style={styles.chevronBtn}
            accessibilityLabel={isExpanded ? 'Collapse folder' : 'Expand folder'}
          />
        ) : (
          <View style={styles.chevronSpacer} />
        )}

        <TouchableRipple
          style={styles.folderTapArea}
          onPress={() => onSelectFolder(node.folder.id)}
          onLongPress={() => setMenuVisible(true)}
          borderless
        >
          <View style={styles.folderLabelRow}>
            <Icon
              source={isSelected ? 'folder' : 'folder-outline'}
              size={20}
              color={
                isSelected ? theme.colors.onSecondaryContainer : theme.colors.onSurfaceVariant
              }
            />
            <Text
              variant="labelLarge"
              numberOfLines={1}
              style={[
                styles.folderName,
                {
                  color: isSelected
                    ? theme.colors.onSecondaryContainer
                    : theme.colors.onSurface,
                },
              ]}
            >
              {node.folder.name}
            </Text>
          </View>
        </TouchableRipple>

        <Menu
          visible={menuVisible}
          onDismiss={() => setMenuVisible(false)}
          anchor={
            <IconButton
              icon="dots-vertical"
              size={18}
              onPress={() => setMenuVisible(true)}
              accessibilityLabel={`Options for ${node.folder.name}`}
            />
          }
        >
          <Menu.Item
            leadingIcon="folder-plus-outline"
            title="New Subfolder"
            onPress={() => {
              setMenuVisible(false);
              onCreateSubfolder(node.folder.id);
            }}
          />
          <Menu.Item
            leadingIcon="pencil-outline"
            title="Rename"
            onPress={() => {
              setMenuVisible(false);
              onRenameFolder(node.folder);
            }}
          />
          <Menu.Item
            leadingIcon="folder-move-outline"
            title="Move"
            onPress={() => {
              setMenuVisible(false);
              onMoveFolder(node.folder);
            }}
          />
          <Divider />
          <Menu.Item
            leadingIcon="delete-outline"
            title="Delete"
            onPress={() => {
              setMenuVisible(false);
              onDeleteFolder(node.folder);
            }}
          />
        </Menu>
      </View>

      {hasChildren && isExpanded
        ? node.children.map((child) => (
            <FolderNodeItem
              key={child.folder.id}
              node={child}
              depth={depth + 1}
              selectedLocation={selectedLocation}
              expandedIds={expandedIds}
              onToggleExpand={onToggleExpand}
              onSelectFolder={onSelectFolder}
              onCreateSubfolder={onCreateSubfolder}
              onRenameFolder={onRenameFolder}
              onMoveFolder={onMoveFolder}
              onDeleteFolder={onDeleteFolder}
            />
          ))
        : null}
    </View>
  );
}

export function VaultDrawer({
  visible,
  selectedLocation,
  selectedTag,
  totalNotesCount,
  trashedCount,
  folderTree,
  tags,
  onClose,
  onSelectLocation,
  onSelectTag,
  onCreateFolder,
  onRenameFolder,
  onMoveFolder,
  onDeleteFolder,
  onOpenTrash,
  onOpenSettings,
}: VaultDrawerProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const drawerWidth = Math.min(320, Math.round(windowWidth * 0.84));

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [slideAnim] = useState(() => new Animated.Value(-drawerWidth));
  const [backdropAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) {
      return;
    }
    slideAnim.setValue(-drawerWidth);
    backdropAnim.setValue(0);
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: motion.base,
        useNativeDriver: true,
      }),
      Animated.timing(backdropAnim, {
        toValue: 1,
        duration: motion.base,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, drawerWidth, slideAnim, backdropAnim]);

  const animateAndClose = useCallback(
    (afterClose?: () => void) => {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -drawerWidth,
          duration: motion.fast,
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: motion.fast,
          useNativeDriver: true,
        }),
      ]).start(() => {
        onClose();
        afterClose?.();
      });
    },
    [slideAnim, backdropAnim, drawerWidth, onClose],
  );

  if (!visible) {
    return null;
  }

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectLocation = (loc: ExplorerLocation) => {
    animateAndClose(() => {
      onSelectTag(null);
      onSelectLocation(loc);
    });
  };

  const handleSelectTag = (tag: string) => {
    animateAndClose(() => {
      onSelectLocation('all');
      onSelectTag(selectedTag === tag ? null : tag);
    });
  };

  return (
    <Portal>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <Animated.View
          style={[
            styles.scrim,
            {
              opacity: backdropAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 0.36],
              }),
            },
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => animateAndClose()} />
        </Animated.View>

        <Animated.View
          style={[
            styles.drawerContainer,
            {
              width: drawerWidth,
              transform: [{ translateX: slideAnim }],
            },
          ]}
        >
          <Surface
            elevation={1}
            style={[
              styles.drawerSurface,
              {
                backgroundColor: theme.colors.elevation.level1,
                paddingTop: insets.top + spacing.md,
                paddingBottom: insets.bottom + spacing.sm,
              },
            ]}
          >
            <View style={styles.header}>
              <View>
                <Text variant="titleLarge" style={{ fontWeight: '700' }}>
                  VaultMD
                </Text>
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {totalNotesCount} {totalNotesCount === 1 ? 'note' : 'notes'}
                </Text>
              </View>
              <IconButton
                icon="close"
                onPress={() => animateAndClose()}
                accessibilityLabel="Close drawer"
              />
            </View>

            <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
              <TouchableRipple
                style={[
                  styles.navPill,
                  selectedLocation === 'all' &&
                    selectedTag === null && {
                      backgroundColor: theme.colors.secondaryContainer,
                    },
                ]}
                onPress={() => handleSelectLocation('all')}
                borderless
              >
                <View style={styles.navPillInner}>
                  <Icon
                    source="note-multiple-outline"
                    size={20}
                    color={
                      selectedLocation === 'all' && selectedTag === null
                        ? theme.colors.onSecondaryContainer
                        : theme.colors.onSurfaceVariant
                    }
                  />
                  <Text
                    variant="labelLarge"
                    style={{
                      color:
                        selectedLocation === 'all' && selectedTag === null
                          ? theme.colors.onSecondaryContainer
                          : theme.colors.onSurface,
                    }}
                  >
                    All Notes
                  </Text>
                </View>
              </TouchableRipple>

              <TouchableRipple
                style={[
                  styles.navPill,
                  selectedLocation === null &&
                    selectedTag === null && {
                      backgroundColor: theme.colors.secondaryContainer,
                    },
                ]}
                onPress={() => handleSelectLocation(null)}
                borderless
              >
                <View style={styles.navPillInner}>
                  <Icon
                    source="home-outline"
                    size={20}
                    color={
                      selectedLocation === null && selectedTag === null
                        ? theme.colors.onSecondaryContainer
                        : theme.colors.onSurfaceVariant
                    }
                  />
                  <Text
                    variant="labelLarge"
                    style={{
                      color:
                        selectedLocation === null && selectedTag === null
                          ? theme.colors.onSecondaryContainer
                          : theme.colors.onSurface,
                    }}
                  >
                    Root Notes
                  </Text>
                </View>
              </TouchableRipple>

              <Divider style={styles.divider} />

              <View style={styles.sectionHeader}>
                <Text
                  variant="labelMedium"
                  style={{ color: theme.colors.onSurfaceVariant, fontWeight: '600' }}
                >
                  FOLDERS
                </Text>
                <IconButton
                  icon="folder-plus-outline"
                  size={18}
                  onPress={() => onCreateFolder(null)}
                  accessibilityLabel="New root folder"
                />
              </View>

              {folderTree.length === 0 ? (
                <Text
                  variant="bodySmall"
                  style={[styles.emptyFoldersText, { color: theme.colors.onSurfaceVariant }]}
                >
                  No folders yet
                </Text>
              ) : (
                folderTree.map((node) => (
                  <FolderNodeItem
                    key={node.folder.id}
                    node={node}
                    depth={0}
                    selectedLocation={selectedTag === null ? selectedLocation : '__none__'}
                    expandedIds={expandedIds}
                    onToggleExpand={toggleExpand}
                    onSelectFolder={(id) => handleSelectLocation(id)}
                    onCreateSubfolder={(parentId) => {
                      setExpandedIds((prev) => new Set(prev).add(parentId));
                      onCreateFolder(parentId);
                    }}
                    onRenameFolder={onRenameFolder}
                    onMoveFolder={onMoveFolder}
                    onDeleteFolder={onDeleteFolder}
                  />
                ))
              )}

              {tags.length > 0 ? (
                <>
                  <Divider style={styles.divider} />
                  <View style={styles.sectionHeader}>
                    <Text
                      variant="labelMedium"
                      style={{ color: theme.colors.onSurfaceVariant, fontWeight: '600' }}
                    >
                      TAGS
                    </Text>
                  </View>
                  {tags.map((item) => {
                    const isTagSelected = selectedTag === item.name;
                    return (
                      <TouchableRipple
                        key={item.name}
                        style={[
                          styles.navPill,
                          isTagSelected && {
                            backgroundColor: theme.colors.secondaryContainer,
                          },
                        ]}
                        onPress={() => handleSelectTag(item.name)}
                        borderless
                      >
                        <View style={styles.tagRow}>
                          <View style={styles.navPillInner}>
                            <Icon
                              source="pound"
                              size={18}
                              color={
                                isTagSelected
                                  ? theme.colors.onSecondaryContainer
                                  : theme.colors.onSurfaceVariant
                              }
                            />
                            <Text
                              variant="labelLarge"
                              style={{
                                color: isTagSelected
                                  ? theme.colors.onSecondaryContainer
                                  : theme.colors.onSurface,
                              }}
                            >
                              {item.name}
                            </Text>
                          </View>
                          <Text
                            variant="labelSmall"
                            style={{ color: theme.colors.onSurfaceVariant }}
                          >
                            {item.count}
                          </Text>
                        </View>
                      </TouchableRipple>
                    );
                  })}
                </>
              ) : null}
            </ScrollView>

            <Divider style={styles.divider} />
            <TouchableRipple
              style={styles.navPill}
              onPress={() => animateAndClose(onOpenTrash)}
              borderless
            >
              <View style={styles.tagRow}>
                <View style={styles.navPillInner}>
                  <Icon source="delete-outline" size={20} color={theme.colors.onSurfaceVariant} />
                  <Text variant="labelLarge">Trash</Text>
                </View>
                {trashedCount > 0 ? (
                  <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                    {trashedCount}
                  </Text>
                ) : null}
              </View>
            </TouchableRipple>

            <TouchableRipple
              style={styles.navPill}
              onPress={() => animateAndClose(onOpenSettings)}
              borderless
            >
              <View style={styles.navPillInner}>
                <Icon source="cog-outline" size={20} color={theme.colors.onSurfaceVariant} />
                <Text variant="labelLarge">Settings</Text>
              </View>
            </TouchableRipple>
          </Surface>
        </Animated.View>
      </View>
    </Portal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#000000',
  },
  drawerContainer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
  drawerSurface: {
    flex: 1,
    borderTopRightRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    paddingHorizontal: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.sm,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: spacing.md,
    gap: 2,
  },
  navPill: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
  },
  navPillInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  divider: {
    marginVertical: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.md,
    minHeight: 36,
  },
  emptyFoldersText: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  drawerItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.full,
    minHeight: 44,
  },
  chevronBtn: {
    margin: 0,
    width: 28,
    height: 28,
  },
  chevronSpacer: {
    width: 28,
  },
  folderTapArea: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
  folderLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  folderName: {
    flex: 1,
  },
});
