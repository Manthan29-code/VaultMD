import { asc, eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { renameJournal, type RenameJournalRow } from '@/db/schema';

export type NewRenameJournalRow = typeof renameJournal.$inferInsert;

export const renameJournalRepo = {
  listAll(): RenameJournalRow[] {
    return db.select().from(renameJournal).orderBy(asc(renameJournal.createdAt)).all();
  },

  create(row: NewRenameJournalRow): void {
    db.insert(renameJournal).values(row).run();
  },

  updatePendingSourceIds(id: string, pendingSourceIds: string): void {
    db.update(renameJournal)
      .set({ pendingSourceIds })
      .where(eq(renameJournal.id, id))
      .run();
  },

  deleteById(id: string): void {
    db.delete(renameJournal).where(eq(renameJournal.id, id)).run();
  },
};
