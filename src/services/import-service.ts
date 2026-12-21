import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import type { NoteRow } from '@/db/schema';
import { extractTitleFromMarkdown, stripFileExtension } from '@/markdown/title';
import { notesService } from './notes-service';

const TEXT_EXTENSIONS = /\.(md|markdown|txt)$/i;

export interface ImportResult {
  imported: NoteRow[];
  skipped: string[];
}

export const importService = {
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
        const fallback = stripFileExtension(name) || 'Imported Note';
        const title = extractTitleFromMarkdown(content, fallback);
        const created = await notesService.createNote({
          title,
          folderId,
          initialContent: content,
        });
        imported.push(created);
      } catch {
        skipped.push(name);
      }
    }

    return { imported, skipped };
  },
};
