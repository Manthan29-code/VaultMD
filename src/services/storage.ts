import { Directory, File, Paths } from 'expo-file-system';

const VAULT_FILES_DIR_NAME = 'vault_files';
const VAULT_ASSETS_DIR_NAME = 'vault_assets';

const noteWriteQueues = new Map<string, Promise<void>>();

export function getVaultFilesDir(): Directory {
  return new Directory(Paths.document, VAULT_FILES_DIR_NAME);
}

export function getVaultAssetsDir(): Directory {
  return new Directory(Paths.document, VAULT_ASSETS_DIR_NAME);
}

export function getNoteFile(noteId: string): File {
  return new File(getVaultFilesDir(), `${noteId}.md`);
}

export function getNoteFileUri(noteId: string): string {
  return getNoteFile(noteId).uri;
}

export function getAssetFile(fileName: string): File {
  return new File(getVaultAssetsDir(), fileName);
}

export function ensureVaultDirectories(): void {
  const filesDir = getVaultFilesDir();
  if (!filesDir.exists) {
    filesDir.create({ intermediates: true, idempotent: true });
  }
  const assetsDir = getVaultAssetsDir();
  if (!assetsDir.exists) {
    assetsDir.create({ intermediates: true, idempotent: true });
  }
}

async function atomicWriteNoteFile(noteId: string, content: string): Promise<void> {
  ensureVaultDirectories();
  const filesDir = getVaultFilesDir();
  const targetFile = new File(filesDir, `${noteId}.md`);
  const tempFile = new File(filesDir, `${noteId}.md.tmp`);

  if (tempFile.exists) {
    tempFile.delete();
  }
  tempFile.create({ overwrite: true });
  tempFile.write(content);
  await tempFile.move(targetFile, { overwrite: true });
}

export const storageService = {
  ensureDirectories(): void {
    ensureVaultDirectories();
  },

  noteExists(noteId: string): boolean {
    return getNoteFile(noteId).exists;
  },

  hasPendingSave(noteId: string): boolean {
    return noteWriteQueues.has(noteId);
  },

  async readNote(noteId: string): Promise<string> {
    const file = getNoteFile(noteId);
    if (!file.exists) {
      throw new Error(`Note file missing for id ${noteId}`);
    }
    return await file.text();
  },

  writeNoteQueued(noteId: string, content: string): Promise<void> {
    const previous = noteWriteQueues.get(noteId) ?? Promise.resolve();
    const next = previous
      .catch(() => {
        // Keep queue alive if a prior write threw
      })
      .then(() => atomicWriteNoteFile(noteId, content));

    const tracked = next.finally(() => {
      if (noteWriteQueues.get(noteId) === tracked) {
        noteWriteQueues.delete(noteId);
      }
    });

    noteWriteQueues.set(noteId, tracked);
    return tracked;
  },

  async flushNote(noteId: string): Promise<void> {
    const pending = noteWriteQueues.get(noteId);
    if (pending) {
      await pending;
    }
  },

  async flushAll(): Promise<void> {
    const pending = Array.from(noteWriteQueues.values());
    if (pending.length > 0) {
      await Promise.allSettled(pending);
    }
  },

  async deleteNoteFile(noteId: string): Promise<void> {
    await this.flushNote(noteId);
    const file = getNoteFile(noteId);
    if (file.exists) {
      file.delete();
    }
    const tempFile = new File(getVaultFilesDir(), `${noteId}.md.tmp`);
    if (tempFile.exists) {
      tempFile.delete();
    }
  },

  deleteFileByUri(uri: string): void {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  },

  async copyAssetFromUri(sourceUri: string, targetFileName: string): Promise<{ size: number }> {
    ensureVaultDirectories();
    const source = new File(sourceUri);
    const target = getAssetFile(targetFileName);
    await source.copy(target, { overwrite: true });
    return { size: target.size ?? 0 };
  },

  async readAssetBase64(fileName: string): Promise<string | null> {
    const file = getAssetFile(fileName);
    if (!file.exists) {
      return null;
    }
    return await file.base64();
  },

  async readAssetBytes(fileName: string): Promise<Uint8Array | null> {
    const file = getAssetFile(fileName);
    if (!file.exists) {
      return null;
    }
    return await file.bytes();
  },

  async writeAssetBytes(fileName: string, data: Uint8Array): Promise<number> {
    ensureVaultDirectories();
    const file = getAssetFile(fileName);
    if (file.exists) {
      file.delete();
    }
    file.create({ overwrite: true });
    await file.write(data);
    return file.size ?? data.byteLength;
  },

  deleteAssetFile(fileName: string): void {
    const file = getAssetFile(fileName);
    if (file.exists) {
      file.delete();
    }
  },

  getStorageBreakdown(): {
    notesCount: number;
    notesBytes: number;
    assetsCount: number;
    assetsBytes: number;
    databaseBytes: number;
  } {
    ensureVaultDirectories();
    let notesCount = 0;
    let notesBytes = 0;
    for (const entry of getVaultFilesDir().list()) {
      if (entry instanceof File && entry.name.endsWith('.md')) {
        notesCount += 1;
        notesBytes += entry.size ?? 0;
      }
    }

    let assetsCount = 0;
    let assetsBytes = 0;
    for (const entry of getVaultAssetsDir().list()) {
      if (entry instanceof File) {
        assetsCount += 1;
        assetsBytes += entry.size ?? 0;
      }
    }

    const dbFile = new File(Paths.document, 'vault.db');
    const databaseBytes = dbFile.exists ? (dbFile.size ?? 0) : 0;

    return {
      notesCount,
      notesBytes,
      assetsCount,
      assetsBytes,
      databaseBytes,
    };
  },

  listVaultMarkdownEntries(): { id: string; file: File }[] {
    ensureVaultDirectories();
    const entries = getVaultFilesDir().list();
    const result: { id: string; file: File }[] = [];

    for (const entry of entries) {
      if (!(entry instanceof File)) {
        continue;
      }
      if (entry.name.endsWith('.md.tmp')) {
        try {
          entry.delete();
        } catch {
          // Ignore locked temp file cleanup errors
        }
        continue;
      }
      if (entry.name.endsWith('.md')) {
        const id = entry.name.slice(0, -3);
        if (id.length > 0) {
          result.push({ id, file: entry });
        }
      }
    }
    return result;
  },
};
