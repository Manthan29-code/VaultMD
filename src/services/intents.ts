import { File, Paths } from 'expo-file-system';
import { extractTitleFromMarkdown, stripFileExtension } from '@/markdown/title';

export interface IncomingExternalDocument {
  title: string;
  content: string;
  fileName: string;
  sourceUri?: string;
}

let pendingExternalDoc: IncomingExternalDocument | null = null;

function inferFileNameFromUri(uri: string, fallback = 'Shared Note.md'): string {
  try {
    const clean = uri.split('?')[0].split('#')[0];
    const last = decodeURIComponent(clean.split('/').pop() ?? '').trim();
    if (last && !last.includes(':')) {
      return last;
    }
  } catch {
    // Fallback below
  }
  return fallback;
}

export const intentsService = {
  setPendingDocument(doc: IncomingExternalDocument): void {
    pendingExternalDoc = doc;
  },

  consumePendingDocument(): IncomingExternalDocument | null {
    const doc = pendingExternalDoc;
    pendingExternalDoc = null;
    return doc;
  },

  async readExternalUri(uri: string, suggestedName?: string): Promise<IncomingExternalDocument> {
    const fileName = suggestedName?.trim() || inferFileNameFromUri(uri);
    let content = '';

    try {
      const source = new File(uri);
      content = await source.text();
    } catch {
      // Fallback for strict content:// providers: copy to cache first
      const tempFile = new File(Paths.cache, `incoming_${Date.now()}.md`);
      try {
        const source = new File(uri);
        await source.copy(tempFile, { overwrite: true });
        content = await tempFile.text();
      } finally {
        try {
          if (tempFile.exists) tempFile.delete();
        } catch {
          // Ignore cache cleanup failure
        }
      }
    }

    const fallbackTitle = stripFileExtension(fileName) || 'Shared Note';
    const title = extractTitleFromMarkdown(content, fallbackTitle);

    return {
      title,
      content,
      fileName,
      sourceUri: uri,
    };
  },

  fromSharedText(text: string, suggestedName?: string): IncomingExternalDocument {
    const fileName = suggestedName?.trim() || 'Shared Note.md';
    const title = extractTitleFromMarkdown(text, stripFileExtension(fileName) || 'Shared Note');
    return {
      title,
      content: text,
      fileName,
    };
  },
};
