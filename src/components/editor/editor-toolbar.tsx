import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Chip, Divider, IconButton, Surface, Text, useTheme } from 'react-native-paper';
import type { NoteRow } from '@/db/schema';
import { spacing } from '@/theme';

export type EditorToolbarAction =
  | 'heading'
  | 'bold'
  | 'italic'
  | 'code'
  | 'checklist'
  | 'table'
  | 'mermaid'
  | 'image'
  | 'linkNote';

interface EditorToolbarProps {
  wikilinkQuery: string | null;
  suggestions: NoteRow[];
  onAction: (action: EditorToolbarAction) => void;
  onSelectWikilink: (title: string) => void;
}

const TOOLBAR_BUTTONS: { action: EditorToolbarAction; icon: string; label: string }[] = [
  { action: 'heading', icon: 'format-header-pound', label: 'Heading' },
  { action: 'bold', icon: 'format-bold', label: 'Bold' },
  { action: 'italic', icon: 'format-italic', label: 'Italic' },
  { action: 'code', icon: 'code-tags', label: 'Code' },
  { action: 'checklist', icon: 'checkbox-marked-outline', label: 'Checklist' },
  { action: 'table', icon: 'table', label: 'Table' },
  { action: 'mermaid', icon: 'sitemap', label: 'Mermaid Block' },
  { action: 'image', icon: 'image-plus', label: 'Embed Image' },
  { action: 'linkNote', icon: 'link-variant', label: 'Link Note' },
];

export function EditorToolbar({
  wikilinkQuery,
  suggestions,
  onAction,
  onSelectWikilink,
}: EditorToolbarProps) {
  const theme = useTheme();
  const trimmedQuery = wikilinkQuery?.trim() ?? '';
  const exactExists = suggestions.some(
    (item) => item.title.trim().toLowerCase() === trimmedQuery.toLowerCase(),
  );

  return (
    <Surface
      elevation={2}
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.elevation.level2,
          borderTopColor: theme.colors.outlineVariant,
        },
      ]}
    >
      {wikilinkQuery !== null ? (
        <View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            contentContainerStyle={styles.suggestScroll}
          >
            <Text
              variant="labelSmall"
              style={[styles.suggestLabel, { color: theme.colors.onSurfaceVariant }]}
            >
              Link:
            </Text>
            {suggestions.slice(0, 8).map((item) => (
              <Chip
                key={item.id}
                compact
                icon="note-outline"
                onPress={() => onSelectWikilink(item.title)}
              >
                {item.title}
              </Chip>
            ))}
            {trimmedQuery.length > 0 && !exactExists ? (
              <Chip
                compact
                icon="plus"
                onPress={() => onSelectWikilink(trimmedQuery)}
              >
                {`[[${trimmedQuery}]]`}
              </Chip>
            ) : null}
          </ScrollView>
          <Divider />
        </View>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        contentContainerStyle={styles.toolbarScroll}
      >
        {TOOLBAR_BUTTONS.map((btn) => (
          <IconButton
            key={btn.action}
            icon={btn.icon}
            size={21}
            onPress={() => onAction(btn.action)}
            accessibilityLabel={btn.label}
            style={styles.iconBtn}
          />
        ))}
      </ScrollView>
    </Surface>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  suggestScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    gap: spacing.xs,
  },
  suggestLabel: {
    marginRight: 2,
  },
  toolbarScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
  },
  iconBtn: {
    margin: 0,
  },
});
