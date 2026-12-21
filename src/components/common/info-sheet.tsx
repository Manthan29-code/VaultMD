import React from 'react';
import { Button, Dialog, List, Portal, Text } from 'react-native-paper';
import type { NoteStats } from '@/markdown/stats';

interface InfoSheetProps {
  visible: boolean;
  noteTitle: string;
  stats: NoteStats;
  onDismiss: () => void;
}

export function InfoSheet({ visible, noteTitle, stats, onDismiss }: InfoSheetProps) {
  const readingLabel =
    stats.words === 0
      ? '0 min'
      : `${stats.readingTimeMinutes} min (~200 WPM)`;

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss}>
        <Dialog.Title>Note Info</Dialog.Title>
        <Dialog.Content>
          <Text variant="labelLarge" numberOfLines={1}>
            {noteTitle}
          </Text>
          <List.Item
            title="Words"
            right={() => <Text variant="bodyLarge">{stats.words.toLocaleString()}</Text>}
          />
          <List.Item
            title="Characters"
            description={`${stats.charactersWithoutSpaces.toLocaleString()} without spaces`}
            right={() => <Text variant="bodyLarge">{stats.characters.toLocaleString()}</Text>}
          />
          <List.Item
            title="Headings"
            right={() => <Text variant="bodyLarge">{stats.headings}</Text>}
          />
          <List.Item
            title="Linked Notes"
            description="Outgoing links + backlinks"
            right={() => <Text variant="bodyLarge">{stats.linkedNotes}</Text>}
          />
          <List.Item
            title="Reading Time"
            right={() => <Text variant="bodyLarge">{readingLabel}</Text>}
          />
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>Close</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}
