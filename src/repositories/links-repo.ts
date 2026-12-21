import { and, desc, eq, isNull, ne, or, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { noteLinks, notes, type NoteRow } from '@/db/schema';

export interface NoteLinkInput {
  targetId: string | null;
  targetTitle: string;
}

export const linksRepo = {
  replaceNoteLinks(sourceId: string, entries: NoteLinkInput[]): void {
    db.transaction((tx) => {
      tx.delete(noteLinks).where(eq(noteLinks.sourceId, sourceId)).run();
      if (entries.length === 0) {
        return;
      }
      tx.insert(noteLinks)
        .values(
          entries.map((entry) => ({
            sourceId,
            targetId: entry.targetId,
            targetTitle: entry.targetTitle,
          })),
        )
        .onConflictDoNothing()
        .run();
    });
  },

  connectUnresolvedLinks(targetId: string, targetTitleKey: string, canonicalTitle: string): void {
    db.update(noteLinks)
      .set({ targetId, targetTitle: canonicalTitle })
      .where(
        and(
          isNull(noteLinks.targetId),
          sql`lower(trim(${noteLinks.targetTitle})) = ${targetTitleKey}`,
        ),
      )
      .run();
  },

  listBacklinks(targetId: string): NoteRow[] {
    return db
      .select({
        id: notes.id,
        folderId: notes.folderId,
        title: notes.title,
        titleKey: notes.titleKey,
        pinned: notes.pinned,
        missingFile: notes.missingFile,
        createdAt: notes.createdAt,
        updatedAt: notes.updatedAt,
        deletedAt: notes.deletedAt,
      })
      .from(noteLinks)
      .innerJoin(notes, eq(noteLinks.sourceId, notes.id))
      .where(
        and(
          eq(noteLinks.targetId, targetId),
          isNull(notes.deletedAt),
          ne(notes.id, targetId),
        ),
      )
      .orderBy(desc(notes.updatedAt))
      .all();
  },

  listSourceIdsLinkingTo(targetId: string, titleKey: string): string[] {
    const rows = db
      .select({ sourceId: noteLinks.sourceId })
      .from(noteLinks)
      .innerJoin(notes, eq(noteLinks.sourceId, notes.id))
      .where(
        and(
          isNull(notes.deletedAt),
          or(
            eq(noteLinks.targetId, targetId),
            and(
              isNull(noteLinks.targetId),
              sql`lower(trim(${noteLinks.targetTitle})) = ${titleKey}`,
            ),
          ),
        ),
      )
      .all();
    return Array.from(new Set(rows.map((r) => r.sourceId)));
  },

  clearNoteLinksOnTrash(noteId: string): void {
    db.transaction((tx) => {
      tx.delete(noteLinks).where(eq(noteLinks.sourceId, noteId)).run();
      tx.update(noteLinks)
        .set({ targetId: null })
        .where(eq(noteLinks.targetId, noteId))
        .run();
    });
  },
};
