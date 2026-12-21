import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import JSZip from 'jszip';
import type { FolderRow, NoteRow } from '@/db/schema';
import { ensureUniqueTitle, extractTitleFromMarkdown, normalizeTitleKey, stripFileExtension } from '@/markdown/title';
import { extractNoteReferences } from '@/markdown/wikilinks';
import {
  deduplicateZipName,
  rewriteLinksForZipExport,
  rewriteLinksForZipImport,
  sanitizeZipSegment,
  validateSafeZipPath,
} from '@/markdown/zip-paths';
import { assetsRepo, foldersRepo, notesRepo } from '@/repositories';
import { indexerService } from './indexer';
import { storageService } from './storage';
import { notifyVaultChanged } from './vault-events';

const MAX_UNPACKED_BYTES = 100 * 1024 * 1024; // 100 MB safety cap
const MAX_ZIP_FILES = 10_000;

interface VaultManifest {
  version: 1;
  exportedAt: number;
  folders: {
    id: string;
    parentId: string | null;
    name: string;
    createdAt: number;
    updatedAt: number;
  }[];
  notes: {
    id: string;
    folderId: string | null;
    title: string;
    pinned: boolean;
    createdAt: number;
    updatedAt: number;
    deletedAt: number | null;
    zipPath: string;
  }[];
  assets: {
    id: string;
    fileName: string;
    mime: string;
    size: number;
    createdAt: number;
    zipPath: string;
  }[];
}

export interface ZipRestoreSummary {
  importedNotes: number;
  skippedIdentical: number;
  copiedConflicts: number;
  importedFolders: number;
  importedAssets: number;
}

function collectSubtreeFolderIds(folders: FolderRow[], rootId: string): Set<string> {
  const byParent = new Map<string | null, string[]>();
  for (const f of folders) {
    const key = f.parentId ?? null;
    const list = byParent.get(key) ?? [];
    list.push(f.id);
    byParent.set(key, list);
  }

  const out = new Set<string>();
  const queue = [rootId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (out.has(id)) continue;
    out.add(id);
    for (const child of byParent.get(id) ?? []) {
      queue.push(child);
    }
  }
  return out;
}

function guessMimeFromExt(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

function isImagePath(path: string): boolean {
  return /\.(png|jpe?g|webp|gif)$/i.test(path);
}

function isMarkdownPath(path: string): boolean {
  return /\.(md|markdown|txt)$/i.test(path);
}

function ensureFolderPathInDb(segments: string[], folderCache: Map<string, string>): string | null {
  let parentId: string | null = null;
  let keyPrefix = '';

  for (const seg of segments) {
    const clean = seg.trim() || 'Folder';
    keyPrefix = keyPrefix ? `${keyPrefix}/${clean.toLowerCase()}` : clean.toLowerCase();
    const cached = folderCache.get(keyPrefix);
    if (cached) {
      parentId = cached;
      continue;
    }

    const all = foldersRepo.listAll();
    const existing = all.find(
      (f) => (f.parentId ?? null) === parentId && f.name.trim().toLowerCase() === clean.toLowerCase(),
    );
    if (existing) {
      folderCache.set(keyPrefix, existing.id);
      parentId = existing.id;
      continue;
    }

    const now = Date.now();
    const created = foldersRepo.create({
      id: Crypto.randomUUID(),
      parentId,
      name: clean,
      createdAt: now,
      updatedAt: now,
    });
    folderCache.set(keyPrefix, created.id);
    parentId = created.id;
  }

  return parentId;
}

export const zipService = {
  async exportVaultZip(subtreeFolderId?: string | null): Promise<string> {
    await storageService.flushAll();

    const allFolders = foldersRepo.listAll();
    const allNotes = notesRepo.listAll();

    const includedFolderIds = subtreeFolderId
      ? collectSubtreeFolderIds(allFolders, subtreeFolderId)
      : new Set(allFolders.map((f) => f.id));

    const exportFolders = allFolders.filter((f) => includedFolderIds.has(f.id));
    const folderById = new Map(exportFolders.map((f) => [f.id, f]));

    const exportNotes: NoteRow[] = subtreeFolderId
      ? allNotes.filter(
          (n) => n.deletedAt === null && n.folderId !== null && includedFolderIds.has(n.folderId),
        )
      : allNotes;

    // Build folder path segments (relative to export root)
    const folderSegmentsMap = new Map<string, string[]>();
    const resolveFolderSegments = (folderId: string | null): string[] => {
      if (!folderId || !folderById.has(folderId)) return [];
      const cached = folderSegmentsMap.get(folderId);
      if (cached) return cached;

      const folder = folderById.get(folderId)!;
      const parentSegs =
        subtreeFolderId && folder.id === subtreeFolderId
          ? []
          : resolveFolderSegments(folder.parentId);
      const segs = [...parentSegs, sanitizeZipSegment(folder.name, 'folder')];
      folderSegmentsMap.set(folderId, segs);
      return segs;
    };

    const usedPerDir = new Map<string, Set<string>>();
    const noteZipSegmentsMap = new Map<string, string[]>();
    const titleKeyZipSegmentsMap = new Map<string, string[]>();

    for (const note of exportNotes) {
      const dirSegs =
        note.deletedAt !== null ? ['_trash'] : resolveFolderSegments(note.folderId);
      const dirKey = dirSegs.join('/');
      let used = usedPerDir.get(dirKey);
      if (!used) {
        used = new Set<string>();
        usedPerDir.set(dirKey, used);
      }

      const fileName = deduplicateZipName(note.title, '.md', used);
      const fullSegs = [...dirSegs, fileName];
      noteZipSegmentsMap.set(note.id, fullSegs);
      if (note.deletedAt === null) {
        titleKeyZipSegmentsMap.set(normalizeTitleKey(note.title), fullSegs);
      }
    }

    // Read notes & collect referenced assets
    const noteContents = new Map<string, string>();
    const referencedAssetIds = new Set<string>();
    for (const note of exportNotes) {
      if (!storageService.noteExists(note.id)) continue;
      const content = await storageService.readNote(note.id);
      noteContents.set(note.id, content);
      const refs = extractNoteReferences(content);
      for (const assetId of refs.assetIds) {
        referencedAssetIds.add(assetId);
      }
    }

    const assetRows = assetsRepo.listByIds(Array.from(referencedAssetIds));
    const assetZipSegmentsMap = new Map<string, string[]>();
    const usedAssetsSet = new Set<string>();

    const zip = new JSZip();
    const manifestAssets: VaultManifest['assets'] = [];

    for (const asset of assetRows) {
      const bytes = await storageService.readAssetBytes(asset.fileName);
      if (!bytes) continue;
      const extMatch = asset.fileName.match(/(\.[^.]+)$/);
      const ext = extMatch ? extMatch[1] : '.jpg';
      const stem = asset.fileName.slice(0, asset.fileName.length - ext.length);
      const safeFile = deduplicateZipName(stem, ext, usedAssetsSet);
      const segs = ['_assets', safeFile];
      const zipPath = segs.join('/');
      assetZipSegmentsMap.set(asset.id, segs);
      zip.file(zipPath, bytes);
      manifestAssets.push({
        id: asset.id,
        fileName: asset.fileName,
        mime: asset.mime,
        size: asset.size,
        createdAt: asset.createdAt,
        zipPath,
      });
    }

    const manifestNotes: VaultManifest['notes'] = [];
    for (const note of exportNotes) {
      const rawContent = noteContents.get(note.id);
      if (rawContent === undefined) continue;

      const fullSegs = noteZipSegmentsMap.get(note.id)!;
      const dirSegs = fullSegs.slice(0, -1);
      const rewritten = rewriteLinksForZipExport(rawContent, {
        currentDirSegments: dirSegs,
        noteIdToZipSegments: noteZipSegmentsMap,
        titleKeyToZipSegments: titleKeyZipSegmentsMap,
        assetIdToZipSegments: assetZipSegmentsMap,
      });

      const zipPath = fullSegs.join('/');
      zip.file(zipPath, rewritten);
      manifestNotes.push({
        id: note.id,
        folderId:
          subtreeFolderId && note.folderId === subtreeFolderId ? null : note.folderId,
        title: note.title,
        pinned: note.pinned,
        createdAt: note.createdAt,
        updatedAt: note.updatedAt,
        deletedAt: note.deletedAt,
        zipPath,
      });
    }

    const manifest: VaultManifest = {
      version: 1,
      exportedAt: Date.now(),
      folders: exportFolders
        .filter((f) => !(subtreeFolderId && f.id === subtreeFolderId))
        .map((f) => ({
          id: f.id,
          parentId:
            subtreeFolderId && f.parentId === subtreeFolderId ? null : f.parentId,
          name: f.name,
          createdAt: f.createdAt,
          updatedAt: f.updatedAt,
        })),
      notes: manifestNotes,
      assets: manifestAssets,
    };

    zip.file('manifest.json', JSON.stringify(manifest, null, 2));

    const zipBytes = await zip.generateAsync({
      type: 'uint8array',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    const stamp = new Date().toISOString().slice(0, 10);
    const baseName = subtreeFolderId
      ? sanitizeZipSegment(folderById.get(subtreeFolderId)?.name ?? 'folder', 'folder')
      : 'VaultMD-Backup';
    const outFile = new File(Paths.cache, `${baseName}-${stamp}.zip`);
    if (outFile.exists) {
      outFile.delete();
    }
    outFile.create({ overwrite: true });
    await outFile.write(zipBytes);

    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(outFile.uri, {
        mimeType: 'application/zip',
        UTI: 'public.zip-archive',
        dialogTitle: 'Export Vault ZIP',
      });
    }

    return outFile.uri;
  },

  async pickAndRestoreZip(): Promise<ZipRestoreSummary | null> {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
      multiple: false,
      copyToCacheDirectory: true,
    });

    if (picked.canceled || !picked.assets.length) {
      return null;
    }

    const zipFile = new File(picked.assets[0].uri);
    const zipBytes = await zipFile.bytes();
    const zip = await JSZip.loadAsync(zipBytes);

    const tempDir = new Directory(Paths.cache, `zip_import_${Crypto.randomUUID()}`);
    tempDir.create({ intermediates: true, idempotent: true });

    try {
      // 1. Validate all paths & unpack into temporary folder with size cap
      const validFiles = new Map<string, File>();
      let totalBytes = 0;
      let fileCount = 0;

      for (const [rawName, entry] of Object.entries(zip.files)) {
        if (entry.dir) continue;
        const safePath = validateSafeZipPath(rawName);
        if (!safePath) {
          throw new Error(`Unsafe ZIP entry path rejected: "${rawName}"`);
        }

        fileCount += 1;
        if (fileCount > MAX_ZIP_FILES) {
          throw new Error('ZIP archive exceeds maximum file count limit.');
        }

        const bytes = await entry.async('uint8array');
        totalBytes += bytes.byteLength;
        if (totalBytes > MAX_UNPACKED_BYTES) {
          throw new Error('ZIP archive exceeds 100 MB unpacked size limit.');
        }

        const segments = safePath.split('/');
        const parentSegments = segments.slice(0, -1);
        const fileName = segments[segments.length - 1];
        const parentDir =
          parentSegments.length > 0 ? new Directory(tempDir, ...parentSegments) : tempDir;
        if (!parentDir.exists) {
          parentDir.create({ intermediates: true, idempotent: true });
        }
        const unpacked = new File(parentDir, fileName);
        unpacked.create({ overwrite: true });
        await unpacked.write(bytes);
        validFiles.set(safePath, unpacked);
      }

      // 2. Commit from temp folder
      let importedNotes = 0;
      let skippedIdentical = 0;
      let copiedConflicts = 0;
      let importedFolders = 0;
      let importedAssets = 0;

      const manifestFile = validFiles.get('manifest.json');
      if (manifestFile) {
        const rawManifest = await manifestFile.text();
        const manifest = JSON.parse(rawManifest) as VaultManifest;
        if (manifest.version !== 1 || !Array.isArray(manifest.notes)) {
          throw new Error('Unsupported manifest.json format.');
        }

        // Restore folders
        const folderIdMap = new Map<string, string>();
        const existingFolders = foldersRepo.listAll();
        const existingFolderIds = new Set(existingFolders.map((f) => f.id));

        for (const mf of manifest.folders ?? []) {
          if (existingFolderIds.has(mf.id)) {
            folderIdMap.set(mf.id, mf.id);
            continue;
          }
          const mappedParent = mf.parentId ? (folderIdMap.get(mf.parentId) ?? null) : null;
          if (!foldersRepo.existsSiblingName(mappedParent, mf.name)) {
            foldersRepo.create({
              id: mf.id,
              parentId: mappedParent,
              name: mf.name,
              createdAt: mf.createdAt,
              updatedAt: mf.updatedAt,
            });
            folderIdMap.set(mf.id, mf.id);
            existingFolderIds.add(mf.id);
            importedFolders += 1;
          } else {
            const match = foldersRepo
              .listAll()
              .find(
                (f) =>
                  (f.parentId ?? null) === mappedParent &&
                  f.name.trim().toLowerCase() === mf.name.trim().toLowerCase(),
              );
            if (match) folderIdMap.set(mf.id, match.id);
          }
        }

        // Restore assets
        const zipPathToAssetId = new Map<string, string>();
        for (const ma of manifest.assets ?? []) {
          const safeAssetPath = validateSafeZipPath(ma.zipPath);
          if (!safeAssetPath) continue;
          const unpacked = validFiles.get(safeAssetPath);
          if (!unpacked) continue;

          zipPathToAssetId.set(safeAssetPath, ma.id);
          if (!assetsRepo.getById(ma.id)) {
            const bytes = await unpacked.bytes();
            const size = await storageService.writeAssetBytes(ma.fileName, bytes);
            assetsRepo.create({
              id: ma.id,
              fileName: ma.fileName,
              mime: ma.mime,
              size,
              createdAt: ma.createdAt,
            });
            importedAssets += 1;
          }
        }

        const zipPathToNoteTitle = new Map<string, string>();
        for (const mn of manifest.notes) {
          const safeNotePath = validateSafeZipPath(mn.zipPath);
          if (safeNotePath) {
            zipPathToNoteTitle.set(safeNotePath, mn.title);
          }
        }

        // Restore notes
        for (const mn of manifest.notes) {
          const safeNotePath = validateSafeZipPath(mn.zipPath);
          if (!safeNotePath) continue;
          const unpacked = validFiles.get(safeNotePath);
          if (!unpacked) continue;

          const rawMd = await unpacked.text();
          const dirSegs = safeNotePath.split('/').slice(0, -1);
          const restoredContent = rewriteLinksForZipImport(rawMd, {
            currentDirSegments: dirSegs,
            zipPathToNoteTitle,
            zipPathToAssetId,
          });

          const existing = notesRepo.getById(mn.id);
          if (existing) {
            const existingContent = storageService.noteExists(existing.id)
              ? await storageService.readNote(existing.id)
              : '';
            if (existingContent === restoredContent) {
              skippedIdentical += 1;
              continue;
            }
            // Same ID, different content -> import as copy
            const copyId = Crypto.randomUUID();
            const { title, titleKey } = ensureUniqueTitle(`${mn.title} (Copy)`, (k) =>
              Boolean(notesRepo.getActiveByTitleKey(k)),
            );
            const targetFolder = mn.folderId ? (folderIdMap.get(mn.folderId) ?? null) : null;
            await storageService.writeNoteQueued(copyId, restoredContent);
            notesRepo.createWithFts(
              {
                id: copyId,
                folderId: targetFolder,
                title,
                titleKey,
                pinned: false,
                missingFile: false,
                createdAt: Date.now(),
                updatedAt: Date.now(),
                deletedAt: null,
              },
              restoredContent,
            );
            indexerService.indexNote(copyId, title, titleKey, restoredContent);
            copiedConflicts += 1;
            continue;
          }

          const { title, titleKey } = ensureUniqueTitle(mn.title, (k) =>
            mn.deletedAt === null ? Boolean(notesRepo.getActiveByTitleKey(k)) : false,
          );
          const targetFolder = mn.folderId ? (folderIdMap.get(mn.folderId) ?? null) : null;
          await storageService.writeNoteQueued(mn.id, restoredContent);
          notesRepo.createWithFts(
            {
              id: mn.id,
              folderId: targetFolder,
              title,
              titleKey,
              pinned: mn.pinned,
              missingFile: false,
              createdAt: mn.createdAt,
              updatedAt: mn.updatedAt,
              deletedAt: mn.deletedAt,
            },
            restoredContent,
          );
          if (mn.deletedAt === null) {
            indexerService.indexNote(mn.id, title, titleKey, restoredContent);
          }
          importedNotes += 1;
        }
      } else {
        // Manifest-less ZIP: import ordinary folders, images, and .md/.txt notes
        const zipPathToAssetId = new Map<string, string>();
        for (const [safePath, unpacked] of validFiles.entries()) {
          if (!isImagePath(safePath)) continue;
          const bytes = await unpacked.bytes();
          const id = Crypto.randomUUID();
          const extMatch = safePath.match(/(\.[^.]+)$/);
          const ext = extMatch ? extMatch[1].toLowerCase() : '.jpg';
          const fileName = `${id}${ext}`;
          const size = await storageService.writeAssetBytes(fileName, bytes);
          assetsRepo.create({
            id,
            fileName,
            mime: guessMimeFromExt(safePath),
            size,
            createdAt: Date.now(),
          });
          zipPathToAssetId.set(safePath, id);
          importedAssets += 1;
        }

        const zipPathToNoteTitle = new Map<string, string>();
        const noteEntries: { safePath: string; unpacked: File; content: string; title: string }[] = [];
        for (const [safePath, unpacked] of validFiles.entries()) {
          if (!isMarkdownPath(safePath)) continue;
          const rawContent = await unpacked.text();
          const fileName = safePath.split('/').pop() ?? 'Note.md';
          const rawTitle = extractTitleFromMarkdown(
            rawContent,
            stripFileExtension(fileName) || 'Imported Note',
          );
          zipPathToNoteTitle.set(safePath, rawTitle);
          noteEntries.push({ safePath, unpacked, content: rawContent, title: rawTitle });
        }

        const folderCache = new Map<string, string>();
        for (const entry of noteEntries) {
          const segs = entry.safePath.split('/');
          const dirSegs = segs.slice(0, -1);
          const beforeCount = folderCache.size;
          const folderId = ensureFolderPathInDb(dirSegs, folderCache);
          if (folderCache.size > beforeCount) {
            importedFolders += folderCache.size - beforeCount;
          }

          const rewritten = rewriteLinksForZipImport(entry.content, {
            currentDirSegments: dirSegs,
            zipPathToNoteTitle,
            zipPathToAssetId,
          });
          const { title, titleKey } = ensureUniqueTitle(entry.title, (k) =>
            Boolean(notesRepo.getActiveByTitleKey(k)),
          );
          const id = Crypto.randomUUID();
          const now = Date.now();
          await storageService.writeNoteQueued(id, rewritten);
          notesRepo.createWithFts(
            {
              id,
              folderId,
              title,
              titleKey,
              pinned: false,
              missingFile: false,
              createdAt: now,
              updatedAt: now,
              deletedAt: null,
            },
            rewritten,
          );
          indexerService.indexNote(id, title, titleKey, rewritten);
          importedNotes += 1;
        }
      }

      notifyVaultChanged();
      return {
        importedNotes,
        skippedIdentical,
        copiedConflicts,
        importedFolders,
        importedAssets,
      };
    } finally {
      try {
        if (tempDir.exists) {
          tempDir.delete();
        }
      } catch {
        // Ignore temp cleanup failures
      }
    }
  },
};
