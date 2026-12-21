import { describe, expect, it } from '@jest/globals';
import {
  ensureUniqueTitle,
  extractFirstH1,
  extractFrontmatterTitle,
  extractTitleFromMarkdown,
  normalizeTitleKey,
  stripFileExtension,
} from '../title';

describe('markdown/title', () => {
  it('normalizes title keys by trimming and lowercasing', () => {
    expect(normalizeTitleKey('  My Note  ')).toBe('my note');
  });

  it('extracts title from YAML frontmatter before H1', () => {
    const content = `---\ntitle: "Frontmatter Title"\ntags: [a, b]\n---\n\n# Heading Title\n`;
    expect(extractFrontmatterTitle(content)).toBe('Frontmatter Title');
    expect(extractTitleFromMarkdown(content, 'file-name')).toBe('Frontmatter Title');
  });

  it('falls back to first H1 outside code fences, then fallback filename', () => {
    const withH1 = '```md\n# Not a heading\n```\n\n# Real Heading\nBody';
    expect(extractFirstH1(withH1)).toBe('Real Heading');
    expect(extractTitleFromMarkdown(withH1, 'fallback')).toBe('Real Heading');
    expect(extractTitleFromMarkdown('Just plain text', 'my-file')).toBe('my-file');
  });

  it('strips markdown/text extensions', () => {
    expect(stripFileExtension('notes.md')).toBe('notes');
    expect(stripFileExtension('readme.markdown')).toBe('readme');
    expect(stripFileExtension('todo.txt')).toBe('todo');
  });

  it('generates incrementing suffixes for duplicate title keys', () => {
    const taken = new Set(['project', 'project (2)']);
    expect(ensureUniqueTitle('Project', (k) => taken.has(k))).toEqual({
      title: 'Project (3)',
      titleKey: 'project (3)',
    });
  });
});
