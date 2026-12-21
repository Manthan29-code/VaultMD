import { describe, expect, it } from '@jest/globals';
import { computeNoteStats, extractHeadings, markdownToPlainText } from '../stats';

describe('markdown/stats', () => {
  it('extracts H1-H3 headings with 1-based line numbers and skips frontmatter & fences', () => {
    const md = [
      '---',
      'title: Test',
      '---',
      '# Title One',
      'Paragraph',
      '```md',
      '# Not a heading',
      '```',
      '## **Bold** [[Target|Section]]',
      '### Subhead',
      '#### Ignored H4',
    ].join('\n');

    expect(extractHeadings(md)).toEqual([
      { level: 1, text: 'Title One', line: 4 },
      { level: 2, text: 'Bold Section', line: 9 },
      { level: 3, text: 'Subhead', line: 10 },
    ]);
  });

  it('converts markdown to clean plain text', () => {
    const md = [
      '---',
      'tags: [a]',
      '---',
      '# Heading',
      '- [x] **Done** with [[Note|alias]] and [Link](https://example.com)',
      '> [!NOTE] Callout body',
    ].join('\n');

    expect(markdownToPlainText(md)).toBe(
      ['Heading', 'Done with alias and Link', 'Callout body'].join('\n'),
    );
  });

  it('computes words, chars, headings, links, and 200 WPM reading time', () => {
    const body = Array.from({ length: 250 }, () => 'word').join(' ');
    const md = `# Top\n\nSee [[Other]]\n\n${body}`;
    const stats = computeNoteStats(md, 2);

    expect(stats.headings).toBe(1);
    expect(stats.linkedNotes).toBe(3); // 1 wikilink + 2 backlinks
    expect(stats.words).toBe(253);
    expect(stats.readingTimeMinutes).toBe(2);
    expect(stats.characters).toBe(md.length);
  });
});
