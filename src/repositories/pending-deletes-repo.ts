import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { pendingDeletes } from '@/db/schema';

export const pendingDeletesRepo = {
  listAll(): string[] {
    return db
      .select({ path: pendingDeletes.path })
      .from(pendingDeletes)
      .all()
      .map((row) => row.path);
  },

  add(path: string, createdAt: number): void {
    db.insert(pendingDeletes)
      .values({ path, createdAt })
      .onConflictDoNothing()
      .run();
  },

  remove(path: string): void {
    db.delete(pendingDeletes).where(eq(pendingDeletes.path, path)).run();
  },
};
