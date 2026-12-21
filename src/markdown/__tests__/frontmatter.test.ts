import { describe, expect, it } from '@jest/globals';
import { parseFrontmatter } from '../frontmatter';

describe('markdown/frontmatter', () => {
  it('parses YAML title and tags array', () => {
    const md = `---\ntitle: Architecture\ntags:\n  - ReactNative\n  - Expo\n  - expo\n---\n\nBody text`;
    const result = parseFrontmatter(md);
    expect(result.valid).toBe(true);
    expect(result.title).toBe('Architecture');
    expect(result.tags).toEqual(['reactnative', 'expo']);
    expect(result.body).toBe('\nBody text');
  });

  it('supports comma-separated tags string', () => {
    const md = `---\ntags: "#work, notes, personal"\n---\nHello`;
    const result = parseFrontmatter(md);
    expect(result.valid).toBe(true);
    expect(result.tags).toEqual(['work', 'notes', 'personal']);
  });

  it('never throws on invalid YAML frontmatter', () => {
    const md = `---\ntitle: [unclosed\n  bad: : yaml\n---\nBody`;
    const result = parseFrontmatter(md);
    expect(result.hasFrontmatter).toBe(true);
    expect(result.valid).toBe(false);
    expect(result.tags).toEqual([]);
    expect(result.body).toBe('Body');
  });
});
