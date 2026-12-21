import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { NoteRow } from '@/db/schema';
import { extractTitleFromMarkdown, stripFileExtension } from '@/markdown/title';
import { sanitizeZipSegment } from '@/markdown/zip-paths';
import { notesService } from './notes-service';
import { storageService } from './storage';

const TEXT_EXTENSIONS = /\.(md|markdown|txt)$/i;

export interface ImportResult {
  imported: NoteRow[];
  skipped: string[];
}

export const importService = {
  async importMarkdownContent(input: {
    content: string;
    fileName?: string;
    folderId: string | null;
  }): Promise<NoteRow> {
    const fallback = input.fileName ? stripFileExtension(input.fileName) : 'Imported Note';
    const title = extractTitleFromMarkdown(input.content, fallback || 'Imported Note');
    return await notesService.createNote({
      title,
      folderId: input.folderId,
      initialContent: input.content,
    });
  },

  async pickAndImportNotes(folderId: string | null): Promise<ImportResult | null> {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ['text/*', 'application/octet-stream'],
      multiple: true,
      copyToCacheDirectory: true,
    });

    if (picked.canceled || !picked.assets.length) {
      return null;
    }

    const imported: NoteRow[] = [];
    const skipped: string[] = [];

    for (const asset of picked.assets) {
      const name = asset.name ?? 'Imported Note.md';
      const isTextMime = asset.mimeType?.startsWith('text/') ?? false;
      if (!TEXT_EXTENSIONS.test(name) && !isTextMime) {
        skipped.push(name);
        continue;
      }

      try {
        const file = new File(asset.uri);
        const content = await file.text();
        const created = await this.importMarkdownContent({
          content,
          fileName: name,
          folderId,
        });
        imported.push(created);
      } catch {
        skipped.push(name);
      }
    }

    return { imported, skipped };
  },

  async exportSingleNote(noteId: string): Promise<string> {
    await storageService.flushNote(noteId);
    const note = notesService.getById(noteId);
    if (!note) {
      throw new Error('Note not found.');
    }

    const content = await notesService.readContent(noteId);
    const fileName = `${sanitizeZipSegment(note.title, 'note')}.md`;
    const cacheFile = new File(Paths.cache, fileName);

    if (cacheFile.exists) {
      cacheFile.delete();
    }
    cacheFile.create({ overwrite: true });
    await cacheFile.write(content, { encoding: 'utf8' });

    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(cacheFile.uri, {
        mimeType: 'text/markdown',
        UTI: 'net.daringfireball.markdown',
        dialogTitle: `Export ${fileName}`,
      });
    }

    return cacheFile.uri;
  },
};
