import { and, desc, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { db, expoDb } from '@/db/client';
import {
  noteLinks,
  notes,
  noteTags,
  pendingDeletes,
  renameJournal,
  type NewNoteRow,
  type NoteRow,
} from '@/db/schema';

export interface NoteReconcileRow {
  id: string;
  title: string;
  missingFile: boolean;
  deletedAt: number | null;
}

export interface SearchResultRow {
  note: NoteRow;
  snippet: string;
}

function buildFtsMatchQuery(raw: string): string | null {
  const tokens = raw
    .trim()
    .split(/\s+/)
    .map((token) => token.replace(/["']/g, '').trim())
    .filter((token) => token.length > 0);
  if (tokens.length === 0) {
    return null;
  }
  return tokens.map((token) => `"${token}"*`).join(' ');
}

export const notesRepo = {
  listAll(): NoteRow[] {
    return db.select().from(notes).all();
  },

  listActive(): NoteRow[] {
    return db
      .select()
      .from(notes)
      .where(isNull(notes.deletedAt))
      .orderBy(desc(notes.pinned), desc(notes.updatedAt))
      .all();
  },

  listTrashed(): NoteRow[] {
    return db
      .select()
      .from(notes)
      .where(isNotNull(notes.deletedAt))
      .orderBy(desc(notes.deletedAt))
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

  renameWithJournalInTx(
    id: string,
    title: string,
    titleKey: string,
    updatedAt: number,
    journalRow: {
      id: string;
      oldTitle: string;
      pendingSourceIds: string;
    } | null,
  ): void {
    db.transaction((tx) => {
      tx.update(notes)
        .set({ title, titleKey, updatedAt })
        .where(eq(notes.id, id))
        .run();
      tx.run(sql`UPDATE notes_fts SET title = ${title} WHERE note_id = ${id}`);
      tx.update(noteLinks)
        .set({ targetTitle: title })
        .where(eq(noteLinks.targetId, id))
        .run();
      if (journalRow) {
        tx.insert(renameJournal)
          .values({
            id: journalRow.id,
            noteId: id,
            oldTitle: journalRow.oldTitle,
            newTitle: title,
            pendingSourceIds: journalRow.pendingSourceIds,
            createdAt: updatedAt,
          })
          .run();
      }
    });
  },

  rename(id: string, title: string, titleKey: string, updatedAt: number): void {
    this.renameWithJournalInTx(id, title, titleKey, updatedAt, null);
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
      tx.delete(noteTags).where(eq(noteTags.noteId, id)).run();
      tx.delete(noteLinks).where(eq(noteLinks.sourceId, id)).run();
      tx.update(noteLinks).set({ targetId: null }).where(eq(noteLinks.targetId, id)).run();
    });
  },

  softDeleteInFolders(folderIds: string[], deletedAt: number): void {
    if (folderIds.length === 0) {
      return;
    }
    db.transaction((tx) => {
      const affected = tx
        .select({ id: notes.id })
        .from(notes)
        .where(and(isNull(notes.deletedAt), inArray(notes.folderId, folderIds)))
        .all();

      for (const { id } of affected) {
        tx.update(notes)
          .set({ deletedAt, folderId: null, pinned: false, updatedAt: deletedAt })
          .where(eq(notes.id, id))
          .run();
        tx.run(sql`DELETE FROM notes_fts WHERE note_id = ${id}`);
        tx.delete(noteTags).where(eq(noteTags.noteId, id)).run();
        tx.delete(noteLinks).where(eq(noteLinks.sourceId, id)).run();
        tx.update(noteLinks).set({ targetId: null }).where(eq(noteLinks.targetId, id)).run();
      }
    });
  },

  restore(
    id: string,
    folderId: string | null,
    title: string,
    titleKey: string,
    updatedAt: number,
  ): void {
    db.update(notes)
      .set({
        deletedAt: null,
        folderId,
        title,
        titleKey,
        updatedAt,
      })
      .where(eq(notes.id, id))
      .run();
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

  searchFts(rawQuery: string): SearchResultRow[] {
    const matchQuery = buildFtsMatchQuery(rawQuery);
    if (!matchQuery) {
      return [];
    }

    try {
      const rows = expoDb.getAllSync<{
        id: string;
        folder_id: string | null;
        title: string;
        title_key: string;
        pinned: number;
        missing_file: number;
        created_at: number;
        updated_at: number;
        deleted_at: number | null;
        snippet_text: string | null;
      }>(
        `SELECT
           n.id, n.folder_id, n.title, n.title_key, n.pinned, n.missing_file,
           n.created_at, n.updated_at, n.deleted_at,
           snippet(notes_fts, 2, '[[HL]]', '[[/HL]]', '…', 20) AS snippet_text
         FROM notes_fts
         INNER JOIN notes n ON n.id = notes_fts.note_id
         WHERE notes_fts MATCH ? AND n.deleted_at IS NULL
         ORDER BY bm25(notes_fts, 0.0, 4.0, 1.0), n.updated_at DESC
         LIMIT 50`,
        [matchQuery],
      );

      return rows.map((r) => ({
        note: {
          id: r.id,
          folderId: r.folder_id,
          title: r.title,
          titleKey: r.title_key,
          pinned: Boolean(r.pinned),
          missingFile: Boolean(r.missing_file),
          createdAt: r.created_at,
          updatedAt: r.updated_at,
          deletedAt: r.deleted_at,
        },
        snippet: r.snippet_text ?? '',
      }));
    } catch {
      return [];
    }
  },
};
