import { describe, expect, it } from '@jest/globals';
import { computeNoteStats, extractHeadings } from '@/markdown/stats';
import { ensureUniqueTitle } from '@/markdown/title';
import { extractNoteReferences, rewriteWikilinks } from '@/markdown/wikilinks';
import { deduplicateZipName } from '@/markdown/zip-paths';

describe('performance & stress', () => {
  it('handles 2,000 note titles and deduplication cleanly', () => {
    const taken = new Set<string>();
    const usedZip = new Set<string>();
    const start = Date.now();

    for (let i = 0; i < 2000; i += 1) {
      const { title, titleKey } = ensureUniqueTitle(`Note ${i % 200}`, (k) => taken.has(k));
      taken.add(titleKey);
      deduplicateZipName(title, '.md', usedZip);
    }

    expect(taken.size).toBe(2000);
    expect(usedZip.size).toBe(2000);
    expect(Date.now() - start).toBeLessThan(2000);
  });

  it('handles a 1 MB Markdown note for headings, links, stats, and wikilink rewrite', () => {
    const chunk = '# Section Heading\n\nParagraph with [[Target]] and [[Target|Alias]] plus `[[Code]]`.\n\n';
    const repeatCount = Math.ceil((1024 * 1024) / chunk.length);
    const largeNote = chunk.repeat(repeatCount);

    expect(largeNote.length).toBeGreaterThanOrEqual(1024 * 1024);

    const start = Date.now();
    const headings = extractHeadings(largeNote);
    const refs = extractNoteReferences(largeNote);
    const stats = computeNoteStats(largeNote, 0);
    const rewritten = rewriteWikilinks(largeNote, 'Target', 'Renamed Target');
    const elapsed = Date.now() - start;

    expect(headings.length).toBe(repeatCount);
    expect(refs.wikilinks.length).toBe(1);
    expect(stats.words).toBeGreaterThan(100_000);
    expect(rewritten.changed).toBe(true);
    expect(elapsed).toBeLessThan(5000);
  });
});
