import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Dialog, List, Portal, TextInput } from 'react-native-paper';
import type { NoteRow } from '@/db/schema';
import { spacing } from '@/theme';

interface NoteLinkPickerDialogProps {
  visible: boolean;
  notes: NoteRow[];
  excludeNoteId: string;
  onDismiss: () => void;
  onSelectTitle: (title: string) => void;
}

function NoteLinkPickerBody({
  notes,
  excludeNoteId,
  onDismiss,
  onSelectTitle,
}: Omit<NoteLinkPickerDialogProps, 'visible'>) {
  const [filter, setFilter] = useState('');

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return notes
      .filter((n) => n.id !== excludeNoteId)
      .filter((n) => !q || n.title.toLowerCase().includes(q));
  }, [notes, excludeNoteId, filter]);

  const trimmed = filter.trim();
  const hasExact = filtered.some((n) => n.title.trim().toLowerCase() === trimmed.toLowerCase());

  return (
    <>
      <Dialog.Title>Link Note</Dialog.Title>
      <Dialog.Content style={styles.searchWrap}>
        <TextInput
          dense
          mode="outlined"
          label="Note title"
          placeholder="Search or enter new note title..."
          value={filter}
          onChangeText={setFilter}
          autoFocus
        />
      </Dialog.Content>
      <Dialog.ScrollArea style={styles.scrollArea}>
        <ScrollView keyboardShouldPersistTaps="handled">
          {trimmed.length > 0 && !hasExact ? (
            <List.Item
              title={`Create link [[${trimmed}]]`}
              left={(props) => <List.Icon {...props} icon="plus" />}
              onPress={() => {
                onSelectTitle(trimmed);
                onDismiss();
              }}
            />
          ) : null}
          {filtered.map((note) => (
            <List.Item
              key={note.id}
              title={note.title}
              left={(props) => <List.Icon {...props} icon="note-outline" />}
              onPress={() => {
                onSelectTitle(note.title);
                onDismiss();
              }}
            />
          ))}
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        <Button onPress={onDismiss}>Cancel</Button>
      </Dialog.Actions>
    </>
  );
}

export function NoteLinkPickerDialog({ visible, onDismiss, ...rest }: NoteLinkPickerDialogProps) {
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss}>
        {visible ? <NoteLinkPickerBody onDismiss={onDismiss} {...rest} /> : null}
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    paddingBottom: spacing.xs,
  },
  scrollArea: {
    maxHeight: 300,
    paddingHorizontal: 0,
  },
});
