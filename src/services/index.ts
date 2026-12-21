export {
  assetsService,
  PermissionDeniedError,
  type EmbeddedImageResult,
  type UnusedAssetsPreview,
} from './assets-service';
export { foldersService, type FolderTreeNode } from './folders-service';
export { importService, type ImportResult } from './import-service';
export { indexerService } from './indexer';
export { notesService, type CreateNoteInput } from './notes-service';
export { reconcileVaultOnStartup, type ReconcileSummary } from './reconcile';
export { renameService } from './rename-service';
export { storageService } from './storage';
export { notifyVaultChanged, subscribeVaultChanged } from './vault-events';
