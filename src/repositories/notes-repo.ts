import { and, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { notes, pendingDeletes, type NewNoteRow, type NoteRow } from '@/db/schema';

export interface NoteReconcileRow {
  id: string;
  title: string;
  missingFile: boolean;
  deletedAt: number | null;
}

export const notesRepo = {
  listActive(): NoteRow[] {
    return db
      .select()
      .from(notes)
      .where(isNull(notes.deletedAt))
      .orderBy(desc(notes.pinned), desc(notes.updatedAt))
      .all();
  },

  listByFolder(folderId: string | null): NoteRow[] {
    const folderCond = folderId === null ? isNull(notes.folderId) : eq(notes.folderId, folderId);
    return db
      .select()
      .from(notes)
      .where(and(isNull(notes.deletedAt), folderCond))
      .orderBy(desc(notes.pinned), desc(notes.updatedAt))
      .all();
  },

  listPinned(): NoteRow[] {
    return db
      .select()
      .from(notes)
      .where(and(isNull(notes.deletedAt), eq(notes.pinned, true)))
      .orderBy(desc(notes.updatedAt))
      .all();
  },

  getById(id: string): NoteRow | undefined {
    return db.select().from(notes).where(eq(notes.id, id)).get();
  },

  getActiveByTitleKey(titleKey: string, excludeId?: string): NoteRow | undefined {
    const cond = excludeId
      ? and(isNull(notes.deletedAt), eq(notes.titleKey, titleKey), ne(notes.id, excludeId))
      : and(isNull(notes.deletedAt), eq(notes.titleKey, titleKey));
    return db.select().from(notes).where(cond).get();
  },

  listAllForReconcile(): NoteReconcileRow[] {
    return db
      .select({
        id: notes.id,
        title: notes.title,
        missingFile: notes.missingFile,
        deletedAt: notes.deletedAt,
      })
      .from(notes)
      .all();
  },

  createWithFts(input: NewNoteRow, body: string): NoteRow {
    db.transaction((tx) => {
      tx.insert(notes).values(input).run();
      tx.run(sql`DELETE FROM notes_fts WHERE note_id = ${input.id}`);
      tx.run(
        sql`INSERT INTO notes_fts (note_id, title, body) VALUES (${input.id}, ${input.title}, ${body})`,
      );
    });
    return {
      ...input,
      pinned: input.pinned ?? false,
      missingFile: input.missingFile ?? false,
      folderId: input.folderId ?? null,
      deletedAt: input.deletedAt ?? null,
    };
  },

  updateContentMeta(id: string, title: string, body: string, updatedAt: number): void {
    db.transaction((tx) => {
      tx.update(notes)
        .set({ updatedAt, missingFile: false })
        .where(eq(notes.id, id))
        .run();
      tx.run(sql`DELETE FROM notes_fts WHERE note_id = ${id}`);
      tx.run(sql`INSERT INTO notes_fts (note_id, title, body) VALUES (${id}, ${title}, ${body})`);
    });
  },

  rename(id: string, title: string, titleKey: string, updatedAt: number): void {
    db.transaction((tx) => {
      tx.update(notes)
        .set({ title, titleKey, updatedAt })
        .where(eq(notes.id, id))
        .run();
      tx.run(sql`UPDATE notes_fts SET title = ${title} WHERE note_id = ${id}`);
    });
  },

  setPinned(id: string, pinned: boolean, updatedAt: number): void {
    db.update(notes)
      .set({ pinned, updatedAt })
      .where(eq(notes.id, id))
      .run();
  },

  moveToFolder(id: string, folderId: string | null, updatedAt: number): void {
    db.update(notes)
      .set({ folderId, updatedAt })
      .where(eq(notes.id, id))
      .run();
  },

  setMissingFile(id: string, missingFile: boolean): void {
    db.update(notes)
      .set({ missingFile })
      .where(eq(notes.id, id))
      .run();
  },

  softDelete(id: string, deletedAt: number): void {
    db.transaction((tx) => {
      tx.update(notes)
        .set({ deletedAt, pinned: false, updatedAt: deletedAt })
        .where(eq(notes.id, id))
        .run();
      tx.run(sql`DELETE FROM notes_fts WHERE note_id = ${id}`);
    });
  },

  schedulePermanentDelete(id: string, filePath: string, createdAt: number): void {
    db.transaction((tx) => {
      tx.insert(pendingDeletes)
        .values({ path: filePath, createdAt })
        .onConflictDoNothing()
        .run();
      tx.delete(notes).where(eq(notes.id, id)).run();
      tx.run(sql`DELETE FROM notes_fts WHERE note_id = ${id}`);
    });
  },
};
