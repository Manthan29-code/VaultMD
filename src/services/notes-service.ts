import * as Crypto from 'expo-crypto';
import type { NoteRow } from '@/db/schema';
import { ensureUniqueTitle, normalizeTitleKey } from '@/markdown/title';
import { notesRepo, pendingDeletesRepo } from '@/repositories';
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

  listByFolder(folderId: string | null): NoteRow[] {
    return notesRepo.listByFolder(folderId);
  },

  listPinned(): NoteRow[] {
    return notesRepo.listPinned();
  },

  getById(id: string): NoteRow | undefined {
    return notesRepo.getById(id);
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
    notifyVaultChanged();
  },

  async flushSaves(noteId?: string): Promise<void> {
    if (noteId) {
      await storageService.flushNote(noteId);
    } else {
      await storageService.flushAll();
    }
  },

  async renameNote(id: string, rawTitle: string): Promise<string> {
    const trimmed = rawTitle.trim();
    if (!trimmed) {
      throw new Error('Note title cannot be empty.');
    }
    await storageService.flushNote(id);

    const existing = notesRepo.getById(id);
    if (!existing) {
      throw new Error('Note not found.');
    }

    const { title, titleKey } = ensureUniqueTitle(trimmed, (key) => {
      if (key === normalizeTitleKey(existing.title)) {
        return false;
      }
      return Boolean(notesRepo.getActiveByTitleKey(key, id));
    });

    notesRepo.rename(id, title, titleKey, Date.now());
    notifyVaultChanged();
    return title;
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

  async permanentDeleteNote(id: string): Promise<void> {
    await storageService.flushNote(id);
    const fileUri = getNoteFileUri(id);
    notesRepo.schedulePermanentDelete(id, fileUri, Date.now());
    await storageService.deleteNoteFile(id);
    pendingDeletesRepo.remove(fileUri);
    notifyVaultChanged();
  },
};
