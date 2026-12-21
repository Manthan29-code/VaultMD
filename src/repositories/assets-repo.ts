import { eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { assets, noteAssets, type AssetRow } from '@/db/schema';

export type NewAssetRow = typeof assets.$inferInsert;

export const assetsRepo = {
  create(input: NewAssetRow): AssetRow {
    db.insert(assets).values(input).run();
    return input as AssetRow;
  },

  getById(id: string): AssetRow | undefined {
    return db.select().from(assets).where(eq(assets.id, id)).get();
  },

  listAll(): AssetRow[] {
    return db.select().from(assets).all();
  },

  listByIds(ids: string[]): AssetRow[] {
    if (ids.length === 0) {
      return [];
    }
    return db.select().from(assets).where(inArray(assets.id, ids)).all();
  },

  listUnused(): AssetRow[] {
    return db
      .select({
        id: assets.id,
        fileName: assets.fileName,
        mime: assets.mime,
        size: assets.size,
        createdAt: assets.createdAt,
      })
      .from(assets)
      .leftJoin(noteAssets, sql`${noteAssets.assetId} = ${assets.id}`)
      .where(isNull(noteAssets.assetId))
      .all();
  },

  deleteByIds(ids: string[]): void {
    if (ids.length === 0) {
      return;
    }
    db.delete(assets).where(inArray(assets.id, ids)).run();
  },

  replaceNoteAssets(noteId: string, assetIds: string[]): void {
    db.transaction((tx) => {
      tx.delete(noteAssets).where(sql`${noteAssets.noteId} = ${noteId}`).run();
      if (assetIds.length === 0) {
        return;
      }

      const existing = tx
        .select({ id: assets.id })
        .from(assets)
        .where(inArray(assets.id, assetIds))
        .all();

      if (existing.length === 0) {
        return;
      }

      tx.insert(noteAssets)
        .values(existing.map((row) => ({ noteId, assetId: row.id })))
        .onConflictDoNothing()
        .run();
    });
  },
};
