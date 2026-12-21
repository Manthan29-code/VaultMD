import * as Crypto from 'expo-crypto';
import type { FolderRow } from '@/db/schema';
import { foldersRepo, notesRepo } from '@/repositories';
import { notifyVaultChanged } from './vault-events';

export interface FolderTreeNode {
  folder: FolderRow;
  children: FolderTreeNode[];
}

function validateFolderName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('Folder name cannot be empty.');
  }
  return trimmed;
}

function buildTree(folders: FolderRow[]): FolderTreeNode[] {
  const childrenMap = new Map<string | null, FolderRow[]>();
  for (const folder of folders) {
    const key = folder.parentId ?? null;
    const list = childrenMap.get(key);
    if (list) {
      list.push(folder);
    } else {
      childrenMap.set(key, [folder]);
    }
  }

  const visit = (parentId: string | null): FolderTreeNode[] => {
    const items = childrenMap.get(parentId) ?? [];
    return items.map((folder) => ({
      folder,
      children: visit(folder.id),
    }));
  };

  return visit(null);
}

function isDescendant(
  folders: FolderRow[],
  ancestorId: string,
  candidateId: string,
): boolean {
  const byId = new Map(folders.map((f) => [f.id, f]));
  let current: string | null = candidateId;
  const visited = new Set<string>();

  while (current !== null) {
    if (current === ancestorId) {
      return true;
    }
    if (visited.has(current)) {
      return true;
    }
    visited.add(current);
    current = byId.get(current)?.parentId ?? null;
  }

  return false;
}

function collectSubtreeFolderIds(folders: FolderRow[], rootId: string): string[] {
  const childrenByParent = new Map<string | null, string[]>();
  for (const folder of folders) {
    const key = folder.parentId ?? null;
    const list = childrenByParent.get(key);
    if (list) {
      list.push(folder.id);
    } else {
      childrenByParent.set(key, [folder.id]);
    }
  }

  const collected: string[] = [];
  const queue = [rootId];
  const seen = new Set<string>();

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (seen.has(current)) {
      continue;
    }
    seen.add(current);
    collected.push(current);
    const children = childrenByParent.get(current) ?? [];
    queue.push(...children);
  }

  return collected;
}

export const foldersService = {
  listAll(): FolderRow[] {
    return foldersRepo.listAll();
  },

  listPinned(): FolderRow[] {
    return foldersRepo.listPinned();
  },

  setPinned(id: string, pinned: boolean): void {
    foldersRepo.setPinned(id, pinned, Date.now());
    notifyVaultChanged();
  },

  getTree(): FolderTreeNode[] {
    return buildTree(foldersRepo.listAll());
  },

  getById(id: string): FolderRow | undefined {
    return foldersRepo.getById(id);
  },

  getBreadcrumb(folderId: string | null): FolderRow[] {
    if (!folderId) {
      return [];
    }
    const all = foldersRepo.listAll();
    const byId = new Map(all.map((f) => [f.id, f]));
    const chain: FolderRow[] = [];
    let current: string | null = folderId;
    const visited = new Set<string>();

    while (current) {
      if (visited.has(current)) {
        break;
      }
      visited.add(current);
      const row = byId.get(current);
      if (!row) {
        break;
      }
      chain.unshift(row);
      current = row.parentId;
    }
    return chain;
  },

  createFolder(rawName: string, parentId: string | null = null): FolderRow {
    const name = validateFolderName(rawName);
    if (parentId !== null && !foldersRepo.getById(parentId)) {
      throw new Error('Parent folder does not exist.');
    }
    if (foldersRepo.existsSiblingName(parentId, name)) {
      throw new Error(`A folder named "${name}" already exists here.`);
    }

    const now = Date.now();
    const created = foldersRepo.create({
      id: Crypto.randomUUID(),
      parentId,
      name,
      createdAt: now,
      updatedAt: now,
    });
    notifyVaultChanged();
    return created;
  },

  renameFolder(id: string, rawName: string): void {
    const name = validateFolderName(rawName);
    const existing = foldersRepo.getById(id);
    if (!existing) {
      throw new Error('Folder not found.');
    }
    if (foldersRepo.existsSiblingName(existing.parentId, name, id)) {
      throw new Error(`A folder named "${name}" already exists here.`);
    }

    foldersRepo.rename(id, name, Date.now());
    notifyVaultChanged();
  },

  moveFolder(id: string, targetParentId: string | null): void {
    const existing = foldersRepo.getById(id);
    if (!existing) {
      throw new Error('Folder not found.');
    }
    if (targetParentId === existing.parentId) {
      return;
    }
    if (targetParentId !== null) {
      if (!foldersRepo.getById(targetParentId)) {
        throw new Error('Destination folder does not exist.');
      }
      const all = foldersRepo.listAll();
      if (isDescendant(all, id, targetParentId)) {
        throw new Error('A folder cannot be moved into itself or its subfolders.');
      }
    }
    if (foldersRepo.existsSiblingName(targetParentId, existing.name, id)) {
      throw new Error(`A folder named "${existing.name}" already exists in the destination.`);
    }

    foldersRepo.move(id, targetParentId, Date.now());
    notifyVaultChanged();
  },

  deleteFolder(id: string): void {
    const existing = foldersRepo.getById(id);
    if (!existing) {
      return;
    }
    const all = foldersRepo.listAll();
    const subtreeIds = collectSubtreeFolderIds(all, id);
    notesRepo.softDeleteInFolders(subtreeIds, Date.now());
    foldersRepo.deleteById(id);
    notifyVaultChanged();
  },
};
