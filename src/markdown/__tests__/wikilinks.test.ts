import { describe, expect, it } from '@jest/globals';
import { extractNoteReferences, rewriteWikilinks, toggleChecklistLine } from '../wikilinks';

describe('markdown/wikilinks', () => {
  it('extracts wikilinks, note:// links, and asset:// links while skipping code', () => {
    const md = [
      'See [[Alpha]] and [[Beta|b]] and [Direct](note://abc-123).',
      'Image ![pic](asset://img-1).',
      'Inline `[[IgnoredInline]]` and `asset://ignored`.',
      '```markdown',
      '[[IgnoredFence]]',
      '[x](note://ignored-id)',
      '```',
      'After fence [[Gamma]].',
    ].join('\n');

    const refs = extractNoteReferences(md);
    expect(refs.wikilinks).toEqual([
      { targetTitle: 'Alpha', targetTitleKey: 'alpha' },
      { targetTitle: 'Beta', targetTitleKey: 'beta' },
      { targetTitle: 'Gamma', targetTitleKey: 'gamma' },
    ]);
    expect(refs.noteIds).toEqual(['abc-123']);
    expect(refs.assetIds).toEqual(['img-1']);
  });

  it('rewrites wikilinks and aliases outside code blocks', () => {
    const md = [
      'Link [[Old Name]] and [[old name|Custom Alias]].',
      'Inline `[[Old Name]]` stays intact.',
      '~~~',
      '[[Old Name|Keep]]',
      '~~~',
      'Also [[Other]].',
    ].join('\n');

    const { content, changed } = rewriteWikilinks(md, 'Old Name', 'New Name');
    expect(changed).toBe(true);
    expect(content).toBe(
      [
        'Link [[New Name]] and [[New Name|Custom Alias]].',
        'Inline `[[Old Name]]` stays intact.',
        '~~~',
        '[[Old Name|Keep]]',
        '~~~',
        'Also [[Other]].',
      ].join('\n'),
    );
  });

  it('toggles checklist item at 1-based line number', () => {
    const md = '# Todo\n- [ ] First\n- [x] Second\n';
    expect(toggleChecklistLine(md, 2, true)).toBe('# Todo\n- [x] First\n- [x] Second\n');
    expect(toggleChecklistLine(md, 3, false)).toBe('# Todo\n- [ ] First\n- [ ] Second\n');
    expect(toggleChecklistLine(md, 1, true)).toBeNull();
  });
});
