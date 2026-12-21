import React, { useMemo } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Dialog, List, Portal, useTheme } from 'react-native-paper';
import type { FolderTreeNode } from '@/services';

interface FolderPickerDialogProps {
  visible: boolean;
  title: string;
  tree: FolderTreeNode[];
  currentFolderId: string | null;
  disabledFolderIds?: Set<string>;
  onDismiss: () => void;
  onSelect: (folderId: string | null) => void;
}

interface FlatNode {
  id: string;
  name: string;
  depth: number;
  disabled: boolean;
}

function flattenTree(
  nodes: FolderTreeNode[],
  depth: number,
  disabledIds: Set<string>,
  parentDisabled: boolean,
  out: FlatNode[],
) {
  for (const node of nodes) {
    const isDisabled = parentDisabled || disabledIds.has(node.folder.id);
    out.push({
      id: node.folder.id,
      name: node.folder.name,
      depth,
      disabled: isDisabled,
    });
    flattenTree(node.children, depth + 1, disabledIds, isDisabled, out);
  }
}

export function FolderPickerDialog({
  visible,
  title,
  tree,
  currentFolderId,
  disabledFolderIds,
  onDismiss,
  onSelect,
}: FolderPickerDialogProps) {
  const theme = useTheme();
  const rows = useMemo(() => {
    const result: FlatNode[] = [];
    flattenTree(tree, 0, disabledFolderIds ?? new Set(), false, result);
    return result;
  }, [tree, disabledFolderIds]);

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss}>
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scrollArea}>
          <ScrollView>
            <List.Item
              title="Root (No Folder)"
              left={(props) => <List.Icon {...props} icon="home-outline" />}
              right={
                currentFolderId === null
                  ? (props) => <List.Icon {...props} icon="check" color={theme.colors.primary} />
                  : undefined
              }
              onPress={() => {
                onSelect(null);
                onDismiss();
              }}
            />
            {rows.map((item) => (
              <List.Item
                key={item.id}
                title={item.name}
                disabled={item.disabled}
                style={{ paddingLeft: item.depth * 16 }}
                titleStyle={item.disabled ? { opacity: 0.4 } : undefined}
                left={(props) => (
                  <List.Icon
                    {...props}
                    icon="folder-outline"
                    color={item.disabled ? theme.colors.onSurfaceDisabled : props.color}
                  />
                )}
                right={
                  currentFolderId === item.id
                    ? (props) => <List.Icon {...props} icon="check" color={theme.colors.primary} />
                    : undefined
                }
                onPress={() => {
                  onSelect(item.id);
                  onDismiss();
                }}
              />
            ))}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss}>Cancel</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  scrollArea: {
    maxHeight: 340,
    paddingHorizontal: 0,
  },
});
