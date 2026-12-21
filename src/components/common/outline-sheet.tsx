import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Dialog, List, Portal, Text, useTheme } from 'react-native-paper';
import type { OutlineHeading } from '@/markdown/stats';
import { spacing } from '@/theme';

interface OutlineSheetProps {
  visible: boolean;
  headings: OutlineHeading[];
  onDismiss: () => void;
  onSelectHeading: (heading: OutlineHeading) => void;
}

export function OutlineSheet({
  visible,
  headings,
  onDismiss,
  onSelectHeading,
}: OutlineSheetProps) {
  const theme = useTheme();

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss}>
        <Dialog.Title>Outline (H1–H3)</Dialog.Title>
        <Dialog.ScrollArea style={styles.scrollArea}>
          <ScrollView>
            {headings.length === 0 ? (
              <Text
                variant="bodyMedium"
                style={[styles.empty, { color: theme.colors.onSurfaceVariant }]}
              >
                No H1–H3 headings in this note yet.
              </Text>
            ) : (
              headings.map((heading, idx) => (
                <List.Item
                  key={`${heading.line}-${idx}`}
                  title={heading.text}
                  description={`Line ${heading.line}`}
                  style={{ paddingLeft: (heading.level - 1) * 14 }}
                  left={() => (
                    <Text
                      variant="labelMedium"
                      style={[styles.levelBadge, { color: theme.colors.primary }]}
                    >
                      {`H${heading.level}`}
                    </Text>
                  )}
                  onPress={() => {
                    onDismiss();
                    onSelectHeading(heading);
                  }}
                />
              ))
            )}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss}>Close</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  scrollArea: {
    maxHeight: 360,
    paddingHorizontal: 0,
  },
  empty: {
    padding: spacing.md,
  },
  levelBadge: {
    alignSelf: 'center',
    marginLeft: spacing.md,
    minWidth: 24,
    fontWeight: '700',
  },
});
