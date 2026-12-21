import * as Crypto from 'expo-crypto';
import type { RenameJournalRow } from '@/db/schema';
import { ensureUniqueTitle, normalizeTitleKey } from '@/markdown/title';
import { rewriteWikilinks } from '@/markdown/wikilinks';
import { linksRepo, notesRepo, renameJournalRepo } from '@/repositories';
import { indexerService } from './indexer';
import { storageService } from './storage';
import { notifyVaultChanged } from './vault-events';

async function executeJournalEntry(entry: RenameJournalRow): Promise<void> {
  let pendingIds: string[] = [];
  try {
    const parsed: unknown = JSON.parse(entry.pendingSourceIds);
    if (Array.isArray(parsed)) {
      pendingIds = parsed.filter((id): id is string => typeof id === 'string');
    }
  } catch {
    pendingIds = [];
  }

  const remaining = [...pendingIds];

  for (const sourceId of pendingIds) {
    const sourceNote = notesRepo.getById(sourceId);
    if (sourceNote && sourceNote.deletedAt === null && storageService.noteExists(sourceId)) {
      const content = await storageService.readNote(sourceId);
      const { content: updated, changed } = rewriteWikilinks(
        content,
        entry.oldTitle,
        entry.newTitle,
      );
      if (changed) {
        await storageService.writeNoteQueued(sourceId, updated);
        notesRepo.updateContentMeta(sourceId, sourceNote.title, updated, Date.now());
        indexerService.indexNote(sourceId, sourceNote.title, sourceNote.titleKey, updated);
      }
    }

    const idx = remaining.indexOf(sourceId);
    if (idx !== -1) {
      remaining.splice(idx, 1);
    }
    renameJournalRepo.updatePendingSourceIds(entry.id, JSON.stringify(remaining));
  }

  renameJournalRepo.deleteById(entry.id);
}

export const renameService = {
  async safeRenameNote(id: string, rawNewTitle: string): Promise<string> {
    const trimmed = rawNewTitle.trim();
    if (!trimmed) {
      throw new Error('Note title cannot be empty.');
    }

    await storageService.flushAll();

    const existing = notesRepo.getById(id);
    if (!existing) {
      throw new Error('Note not found.');
    }

    const { title: finalTitle, titleKey: finalTitleKey } = ensureUniqueTitle(trimmed, (key) => {
      if (key === normalizeTitleKey(existing.title)) {
        return false;
      }
      return Boolean(notesRepo.getActiveByTitleKey(key, id));
    });

    if (finalTitle === existing.title) {
      return finalTitle;
    }

    const oldTitle = existing.title;
    const oldTitleKey = existing.titleKey;
    const sourceIds = linksRepo
      .listSourceIdsLinkingTo(id, oldTitleKey)
      .filter((sourceId) => sourceId !== id);

    const now = Date.now();
    const journalRow =
      sourceIds.length > 0
        ? {
            id: Crypto.randomUUID(),
            oldTitle,
            pendingSourceIds: JSON.stringify(sourceIds),
          }
        : null;

    notesRepo.renameWithJournalInTx(id, finalTitle, finalTitleKey, now, journalRow);

    if (journalRow) {
      await executeJournalEntry({
        id: journalRow.id,
        noteId: id,
        oldTitle,
        newTitle: finalTitle,
        pendingSourceIds: journalRow.pendingSourceIds,
        createdAt: now,
      });
    }

    linksRepo.connectUnresolvedLinks(id, finalTitleKey, finalTitle);
    notifyVaultChanged();
    return finalTitle;
  },

  async resumePendingRenames(): Promise<number> {
    const entries = renameJournalRepo.listAll();
    if (entries.length === 0) {
      return 0;
    }
    let resumed = 0;
    for (const entry of entries) {
      await executeJournalEntry(entry);
      resumed += 1;
    }
    if (resumed > 0) {
      notifyVaultChanged();
    }
    return resumed;
  },
};
