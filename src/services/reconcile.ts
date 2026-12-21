import { ensureUniqueTitle, extractTitleFromMarkdown } from '@/markdown/title';
import { notesRepo, pendingDeletesRepo } from '@/repositories';
import { indexerService } from './indexer';
import { renameService } from './rename-service';
import { storageService } from './storage';
import { notifyVaultChanged } from './vault-events';

export interface ReconcileSummary {
  cleanedPendingDeletes: number;
  recoveredOrphans: number;
  flaggedMissingFiles: number;
  resumedRenames: number;
}

export async function reconcileVaultOnStartup(): Promise<ReconcileSummary> {
  storageService.ensureDirectories();

  let cleanedPendingDeletes = 0;
  let recoveredOrphans = 0;
  let flaggedMissingFiles = 0;

  // 1. Finish any interrupted permanent deletions before scanning disk
  const pendingPaths = pendingDeletesRepo.listAll();
  const pendingSet = new Set(pendingPaths);

  for (const path of pendingPaths) {
    try {
      storageService.deleteFileByUri(path);
      pendingDeletesRepo.remove(path);
      pendingSet.delete(path);
      cleanedPendingDeletes += 1;
    } catch {
      // Leave in pending_deletes to retry on next startup
    }
  }

  // 2. Scan disk files and compare with DB rows
  const diskEntries = storageService.listVaultMarkdownEntries();
  const dbRows = notesRepo.listAllForReconcile();
  const dbById = new Map(dbRows.map((row) => [row.id, row]));

  for (const { id, file } of diskEntries) {
    if (pendingSet.has(file.uri) || dbById.has(id)) {
      continue;
    }

    try {
      const content = await file.text();
      const rawTitle = extractTitleFromMarkdown(content, `Recovered ${id.slice(0, 8)}`);
      const { title, titleKey } = ensureUniqueTitle(rawTitle, (key) =>
        Boolean(notesRepo.getActiveByTitleKey(key)),
      );
      const now = Date.now();
      notesRepo.createWithFts(
        {
          id,
          folderId: null,
          title,
          titleKey,
          pinned: false,
          missingFile: false,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
        content,
      );
      indexerService.indexNote(id, title, titleKey, content);
      recoveredOrphans += 1;
    } catch {
      // Skip unreadable orphan file rather than crashing startup
    }
  }

  // 3. Flag active rows whose .md file is missing (and clear flags if restored)
  for (const row of dbRows) {
    if (row.deletedAt !== null) {
      continue;
    }
    const existsOnDisk = storageService.noteExists(row.id);
    if (!existsOnDisk && !row.missingFile) {
      notesRepo.setMissingFile(row.id, true);
      flaggedMissingFiles += 1;
    } else if (existsOnDisk && row.missingFile) {
      notesRepo.setMissingFile(row.id, false);
    }
  }

  // 4. Resume any interrupted rename journals
  const resumedRenames = await renameService.resumePendingRenames();

  if (
    cleanedPendingDeletes > 0 ||
    recoveredOrphans > 0 ||
    flaggedMissingFiles > 0 ||
    resumedRenames > 0
  ) {
    notifyVaultChanged();
  }

  return {
    cleanedPendingDeletes,
    recoveredOrphans,
    flaggedMissingFiles,
    resumedRenames,
  };
}
