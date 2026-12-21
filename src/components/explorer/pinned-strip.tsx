import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Icon, Surface, Text, TouchableRipple, useTheme } from 'react-native-paper';
import type { NoteRow } from '@/db/schema';
import { radius, spacing } from '@/theme';

interface PinnedStripProps {
  notes: NoteRow[];
  onOpenNote: (note: NoteRow) => void;
  onUnpinNote: (note: NoteRow) => void;
}

export function PinnedStrip({ notes, onOpenNote, onUnpinNote }: PinnedStripProps) {
  const theme = useTheme();

  if (notes.length === 0) {
    return null;
  }

  return (
    <View style={styles.wrapper}>
      <Text
        variant="labelMedium"
        style={[styles.label, { color: theme.colors.onSurfaceVariant }]}
      >
        PINNED
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {notes.map((note) => (
          <Surface
            key={note.id}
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
              onPress={() => onOpenNote(note)}
              onLongPress={() => onUnpinNote(note)}
              borderless
            >
              <View style={styles.cardInner}>
                <Icon
                  source="pin"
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
                  {note.title}
                </Text>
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
    maxWidth: 190,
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
