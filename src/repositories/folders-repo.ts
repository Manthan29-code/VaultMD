import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { folders, type FolderRow, type NewFolderRow } from '@/db/schema';

export const foldersRepo = {
  listAll(): FolderRow[] {
    return db
      .select()
      .from(folders)
      .orderBy(asc(sql`lower(${folders.name})`))
      .all();
  },

  listPinned(): FolderRow[] {
    return db
      .select()
      .from(folders)
      .where(eq(folders.pinned, true))
      .orderBy(asc(sql`lower(${folders.name})`))
      .all();
  },

  getById(id: string): FolderRow | undefined {
    return db.select().from(folders).where(eq(folders.id, id)).get();
  },

  existsSiblingName(parentId: string | null, name: string, excludeId?: string): boolean {
    const normalized = name.trim().toLowerCase();
    const parentCond = parentId === null ? isNull(folders.parentId) : eq(folders.parentId, parentId);
    const nameCond = sql`lower(trim(${folders.name})) = ${normalized}`;
    const conds = excludeId
      ? and(parentCond, nameCond, ne(folders.id, excludeId))
      : and(parentCond, nameCond);

    const row = db.select({ id: folders.id }).from(folders).where(conds).get();
    return Boolean(row);
  },

  create(input: NewFolderRow): FolderRow {
    db.insert(folders).values(input).run();
    return input as FolderRow;
  },

  rename(id: string, name: string, updatedAt: number): void {
    db.update(folders)
      .set({ name, updatedAt })
      .where(eq(folders.id, id))
      .run();
  },

  move(id: string, parentId: string | null, updatedAt: number): void {
    db.update(folders)
      .set({ parentId, updatedAt })
      .where(eq(folders.id, id))
      .run();
  },

  setPinned(id: string, pinned: boolean, updatedAt: number): void {
    db.update(folders)
      .set({ pinned, updatedAt })
      .where(eq(folders.id, id))
      .run();
  },

  deleteById(id: string): void {
    db.delete(folders).where(eq(folders.id, id)).run();
  },
};
