import { describe, expect, it } from '@jest/globals';
import {
  computeRelativePath,
  deduplicateZipName,
  rewriteLinksForZipExport,
  rewriteLinksForZipImport,
  validateSafeZipPath,
} from '../zip-paths';

describe('markdown/zip-paths', () => {
  it('rejects traversal, absolute, and null-byte ZIP paths', () => {
    expect(validateSafeZipPath('../secret.md')).toBeNull();
    expect(validateSafeZipPath('folder/../../etc/passwd')).toBeNull();
    expect(validateSafeZipPath('/root/note.md')).toBeNull();
    expect(validateSafeZipPath('C:\\Users\\note.md')).toBeNull();
    expect(validateSafeZipPath('bad\0.md')).toBeNull();
    expect(validateSafeZipPath('Projects/2026/Plan.md')).toBe('Projects/2026/Plan.md');
  });

  it('computes depth-accurate relative paths', () => {
    expect(computeRelativePath([], ['_assets', 'pic.jpg'])).toBe('_assets/pic.jpg');
    expect(computeRelativePath(['Work'], ['_assets', 'pic.jpg'])).toBe('../_assets/pic.jpg');
    expect(computeRelativePath(['Work', 'Q1'], ['_assets', 'pic.jpg'])).toBe(
      '../../_assets/pic.jpg',
    );
    expect(computeRelativePath(['Work', 'Q1'], ['Work', 'Q2', 'Note.md'])).toBe('../Q2/Note.md');
  });

  it('deduplicates file names case-insensitively per directory', () => {
    const used = new Set<string>();
    expect(deduplicateZipName('Daily', '.md', used)).toBe('Daily.md');
    expect(deduplicateZipName('daily', '.md', used)).toBe('daily (2).md');
    expect(deduplicateZipName('Daily', '.md', used)).toBe('Daily (3).md');
  });

  it('rewrites wikilinks, note://, and asset:// on export and back on import while skipping code', () => {
    const original = [
      'See [[Target Note|Alias]] and [Direct](note://n2).',
      '![img](asset://a1)',
      '```md',
      '[[Target Note]]',
      '```',
    ].join('\n');

    const exported = rewriteLinksForZipExport(original, {
      currentDirSegments: ['Work', 'Sub'],
      noteIdToZipSegments: new Map([['n2', ['Other.md']]]),
      titleKeyToZipSegments: new Map([['target note', ['Work', 'Target Note.md']]]),
      assetIdToZipSegments: new Map([['a1', ['_assets', 'a1.jpg']]]),
    });

    expect(exported).toBe(
      [
        'See [Alias](../Target%20Note.md) and [Direct](../../Other.md).',
        '![img](../../_assets/a1.jpg)',
        '```md',
        '[[Target Note]]',
        '```',
      ].join('\n'),
    );

    const imported = rewriteLinksForZipImport(exported, {
      currentDirSegments: ['Work', 'Sub'],
      zipPathToNoteTitle: new Map([
        ['Work/Target Note.md', 'Target Note'],
        ['Other.md', 'Direct'],
      ]),
      zipPathToAssetId: new Map([['_assets/a1.jpg', 'a1']]),
    });

    expect(imported).toBe(
      [
        'See [[Target Note|Alias]] and [[Direct]].',
        '![img](asset://a1)',
        '```md',
        '[[Target Note]]',
        '```',
      ].join('\n'),
    );
  });
});
