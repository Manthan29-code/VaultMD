import * as Crypto from 'expo-crypto';
import { asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { notes, noteTags, tags } from '@/db/schema';

export interface TagCount {
  name: string;
  count: number;
}

export const tagsRepo = {
  replaceNoteTags(noteId: string, tagNames: string[]): void {
    db.transaction((tx) => {
      tx.delete(noteTags).where(eq(noteTags.noteId, noteId)).run();
      if (tagNames.length === 0) {
        return;
      }

      const uniqueNames = Array.from(
        new Set(tagNames.map((t) => t.trim().toLowerCase()).filter(Boolean)),
      );
      if (uniqueNames.length === 0) {
        return;
      }

      const existing = tx
        .select()
        .from(tags)
        .where(inArray(tags.name, uniqueNames))
        .all();
      const idByName = new Map(existing.map((row) => [row.name, row.id]));

      const missing = uniqueNames.filter((name) => !idByName.has(name));
      if (missing.length > 0) {
        const toInsert = missing.map((name) => {
          const id = Crypto.randomUUID();
          idByName.set(name, id);
          return { id, name };
        });
        tx.insert(tags).values(toInsert).onConflictDoNothing().run();
      }

      const links = uniqueNames
        .map((name) => idByName.get(name))
        .filter((id): id is string => Boolean(id))
        .map((tagId) => ({ noteId, tagId }));

      if (links.length > 0) {
        tx.insert(noteTags).values(links).onConflictDoNothing().run();
      }
    });
  },

  clearNoteTags(noteId: string): void {
    db.delete(noteTags).where(eq(noteTags.noteId, noteId)).run();
  },

  listTagsForNote(noteId: string): string[] {
    return db
      .select({ name: tags.name })
      .from(noteTags)
      .innerJoin(tags, eq(noteTags.tagId, tags.id))
      .where(eq(noteTags.noteId, noteId))
      .orderBy(asc(tags.name))
      .all()
      .map((row) => row.name);
  },

  listAllActiveTags(): TagCount[] {
    return db
      .select({
        name: tags.name,
        count: sql<number>`count(DISTINCT ${notes.id})`,
      })
      .from(tags)
      .innerJoin(noteTags, eq(noteTags.tagId, tags.id))
      .innerJoin(notes, eq(noteTags.noteId, notes.id))
      .where(isNull(notes.deletedAt))
      .groupBy(tags.id, tags.name)
      .orderBy(asc(tags.name))
      .all();
  },

  listAllActiveNoteTagPairs(): { noteId: string; tag: string }[] {
    return db
      .select({
        noteId: noteTags.noteId,
        tag: tags.name,
      })
      .from(noteTags)
      .innerJoin(tags, eq(noteTags.tagId, tags.id))
      .innerJoin(notes, eq(noteTags.noteId, notes.id))
      .where(isNull(notes.deletedAt))
      .orderBy(asc(tags.name))
      .all();
  },
};
