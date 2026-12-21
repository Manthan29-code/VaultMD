import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import type { AssetRow } from '@/db/schema';
import { extractNoteReferences } from '@/markdown/wikilinks';
import { assetsRepo } from '@/repositories';
import { storageService } from './storage';

const MAX_IMAGE_WIDTH = 1600;

export class PermissionDeniedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PermissionDeniedError';
  }
}

export interface EmbeddedImageResult {
  asset: AssetRow;
  markdown: string;
}

export interface UnusedAssetsPreview {
  count: number;
  totalBytes: number;
  assets: AssetRow[];
}

export const assetsService = {
  async pickOrCaptureImage(source: 'library' | 'camera'): Promise<EmbeddedImageResult | null> {
    if (source === 'library') {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') {
        throw new PermissionDeniedError(
          'Photo library permission was denied. Enable it in system settings to embed images.',
        );
      }
    } else {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (perm.status !== 'granted') {
        throw new PermissionDeniedError(
          'Camera permission was denied. Enable it in system settings to take photos.',
        );
      }
    }

    const picked =
      source === 'library'
        ? await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.9,
          })
        : await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.9,
          });

    if (picked.canceled || !picked.assets || picked.assets.length === 0) {
      return null;
    }

    const pickedAsset = picked.assets[0];
    const manipulator = ImageManipulator.manipulate(pickedAsset.uri);
    if ((pickedAsset.width ?? 0) > MAX_IMAGE_WIDTH) {
      manipulator.resize({ width: MAX_IMAGE_WIDTH });
    }
    const rendered = await manipulator.renderAsync();
    const saved = await rendered.saveAsync({
      compress: 0.85,
      format: SaveFormat.JPEG,
    });

    const id = Crypto.randomUUID();
    const fileName = `${id}.jpg`;
    const { size } = await storageService.copyAssetFromUri(saved.uri, fileName);

    const row = assetsRepo.create({
      id,
      fileName,
      mime: 'image/jpeg',
      size,
      createdAt: Date.now(),
    });

    return {
      asset: row,
      markdown: `![image](asset://${id})`,
    };
  },

  async resolveAssetsForContent(content: string): Promise<Record<string, string>> {
    const { assetIds } = extractNoteReferences(content);
    if (assetIds.length === 0) {
      return {};
    }

    const rows = assetsRepo.listByIds(assetIds);
    const result: Record<string, string> = {};

    for (const row of rows) {
      const base64 = await storageService.readAssetBase64(row.fileName);
      if (base64) {
        result[row.id] = `data:${row.mime};base64,${base64}`;
      }
    }
    return result;
  },

  async previewUnusedImages(): Promise<UnusedAssetsPreview> {
    await storageService.flushAll();
    const unused = assetsRepo.listUnused();
    const totalBytes = unused.reduce((sum, item) => sum + item.size, 0);
    return {
      count: unused.length,
      totalBytes,
      assets: unused,
    };
  },

  async cleanUnusedImages(): Promise<{ deletedCount: number; freedBytes: number }> {
    await storageService.flushAll();
    const unused = assetsRepo.listUnused();
    if (unused.length === 0) {
      return { deletedCount: 0, freedBytes: 0 };
    }

    const deletedIds: string[] = [];
    let freedBytes = 0;

    for (const asset of unused) {
      try {
        storageService.deleteAssetFile(asset.fileName);
        deletedIds.push(asset.id);
        freedBytes += asset.size;
      } catch {
        // Skip files that couldn't be removed
      }
    }

    assetsRepo.deleteByIds(deletedIds);
    return {
      deletedCount: deletedIds.length,
      freedBytes,
    };
  },
};
