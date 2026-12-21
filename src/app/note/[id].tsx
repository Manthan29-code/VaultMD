import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { NoteScreen } from '@/screens/note-screen';

export default function NoteRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (!id) {
    return null;
  }
  return <NoteScreen noteId={id} />;
}
