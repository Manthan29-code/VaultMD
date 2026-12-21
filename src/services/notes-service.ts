import * as Crypto from 'expo-crypto';
import type { NoteRow } from '@/db/schema';
import { ensureUniqueTitle, normalizeTitleKey } from '@/markdown/title';
import { toggleChecklistLine } from '@/markdown/wikilinks';
import {
  foldersRepo,
  linksRepo,
  notesRepo,
  pendingDeletesRepo,
  tagsRepo,
  type SearchResultRow,
  type TagCount,
} from '@/repositories';
import { indexerService } from './indexer';
import { renameService } from './rename-service';
import { getNoteFileUri, storageService } from './storage';
import { notifyVaultChanged } from './vault-events';

export interface CreateNoteInput {
  title?: string;
  folderId?: string | null;
  initialContent?: string;
}

export const notesService = {
  listActive(): NoteRow[] {
    return notesRepo.listActive();
  },

  listTrashed(): NoteRow[] {
    return notesRepo.listTrashed();
  },

  listByFolder(folderId: string | null): NoteRow[] {
    return notesRepo.listByFolder(folderId);
  },

  listPinned(): NoteRow[] {
    return notesRepo.listPinned();
  },

  getById(id: string): NoteRow | undefined {
    return notesRepo.getById(id);
  },

  getByTitle(title: string): NoteRow | undefined {
    return notesRepo.getActiveByTitleKey(normalizeTitleKey(title));
  },

  getBacklinks(noteId: string): NoteRow[] {
    return linksRepo.listBacklinks(noteId);
  },

  getTagsForNote(noteId: string): string[] {
    return tagsRepo.listTagsForNote(noteId);
  },

  listAllActiveTags(): TagCount[] {
    return tagsRepo.listAllActiveTags();
  },

  listNoteTagMap(): Map<string, string[]> {
    const pairs = tagsRepo.listAllActiveNoteTagPairs();
    const map = new Map<string, string[]>();
    for (const pair of pairs) {
      const existing = map.get(pair.noteId);
      if (existing) {
        existing.push(pair.tag);
      } else {
        map.set(pair.noteId, [pair.tag]);
      }
    }
    return map;
  },

  searchNotes(query: string): SearchResultRow[] {
    return notesRepo.searchFts(query);
  },

  hasPendingSave(noteId: string): boolean {
    return storageService.hasPendingSave(noteId);
  },

  async readContent(id: string): Promise<string> {
    await storageService.flushNote(id);
    return await storageService.readNote(id);
  },

  async createNote(input: CreateNoteInput = {}): Promise<NoteRow> {
    const id = Crypto.randomUUID();
    const desiredTitle = input.title?.trim() || 'Untitled';
    const { title, titleKey } = ensureUniqueTitle(desiredTitle, (key) =>
      Boolean(notesRepo.getActiveByTitleKey(key)),
    );
    const content = input.initialContent ?? `# ${title}\n\n`;
    const now = Date.now();

    await storageService.writeNoteQueued(id, content);

    try {
      const created = notesRepo.createWithFts(
        {
          id,
          folderId: input.folderId ?? null,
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
      notifyVaultChanged();
      return created;
    } catch (error) {
      await storageService.deleteNoteFile(id).catch(() => {});
      throw error;
    }
  },

  async saveContent(id: string, content: string): Promise<void> {
    const note = notesRepo.getById(id);
    if (!note || note.deletedAt !== null) {
      return;
    }
    await storageService.writeNoteQueued(id, content);
    notesRepo.updateContentMeta(id, note.title, content, Date.now());
    indexerService.indexNote(id, note.title, note.titleKey, content);
    notifyVaultChanged();
  },

  async toggleChecklist(
    id: string,
    lineNumber: number,
    checked: boolean,
  ): Promise<string | null> {
    if (storageService.hasPendingSave(id)) {
      return null;
    }
    const content = await this.readContent(id);
    const updated = toggleChecklistLine(content, lineNumber, checked);
    if (updated === null) {
      return null;
    }
    await this.saveContent(id, updated);
    return updated;
  },

  async flushSaves(noteId?: string): Promise<void> {
    if (noteId) {
      await storageService.flushNote(noteId);
    } else {
      await storageService.flushAll();
    }
  },

  async renameNote(id: string, rawTitle: string): Promise<string> {
    return await renameService.safeRenameNote(id, rawTitle);
  },

  setPinned(id: string, pinned: boolean): void {
    notesRepo.setPinned(id, pinned, Date.now());
    notifyVaultChanged();
  },

  moveToFolder(id: string, folderId: string | null): void {
    notesRepo.moveToFolder(id, folderId, Date.now());
    notifyVaultChanged();
  },

  async softDeleteNote(id: string): Promise<void> {
    await storageService.flushNote(id);
    notesRepo.softDelete(id, Date.now());
    notifyVaultChanged();
  },

  async restoreNote(id: string): Promise<NoteRow> {
    const trashed = notesRepo.getById(id);
    if (!trashed) {
      throw new Error('Note not found.');
    }

    const restoredFolderId =
      trashed.folderId && foldersRepo.getById(trashed.folderId) ? trashed.folderId : null;

    const { title, titleKey } = ensureUniqueTitle(trashed.title, (key) =>
      Boolean(notesRepo.getActiveByTitleKey(key, id)),
    );

    const now = Date.now();
    notesRepo.restore(id, restoredFolderId, title, titleKey, now);

    if (storageService.noteExists(id)) {
      const content = await storageService.readNote(id);
      notesRepo.updateContentMeta(id, title, content, now);
      indexerService.indexNote(id, title, titleKey, content);
    } else {
      notesRepo.setMissingFile(id, true);
    }

    notifyVaultChanged();
    return notesRepo.getById(id)!;
  },

  async permanentDeleteNote(id: string): Promise<void> {
    await storageService.flushNote(id);
    const fileUri = getNoteFileUri(id);
    notesRepo.schedulePermanentDelete(id, fileUri, Date.now());
    await storageService.deleteNoteFile(id);
    pendingDeletesRepo.remove(fileUri);
    notifyVaultChanged();
  },

  async emptyTrash(): Promise<number> {
    const trashed = notesRepo.listTrashed();
    for (const item of trashed) {
      await this.permanentDeleteNote(item.id);
    }
    return trashed.length;
  },
};
