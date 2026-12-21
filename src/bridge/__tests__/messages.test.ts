import { describe, expect, it } from '@jest/globals';
import { isStaleWebViewMessage, parseWebViewMessage } from '../messages';

describe('bridge/messages', () => {
  it('parses valid changed message', () => {
    const msg = parseWebViewMessage(
      JSON.stringify({
        type: 'changed',
        noteId: 'n1',
        revision: 3,
        content: '# Hello',
      }),
    );
    expect(msg).toEqual({
      type: 'changed',
      noteId: 'n1',
      revision: 3,
      content: '# Hello',
    });
  });

  it('rejects malformed or unknown messages', () => {
    expect(parseWebViewMessage('not-json')).toBeNull();
    expect(parseWebViewMessage(JSON.stringify({ type: 'unknown', noteId: 'n1', revision: 1 }))).toBeNull();
    expect(parseWebViewMessage(JSON.stringify({ type: 'changed', noteId: 'n1', revision: 1 }))).toBeNull();
  });

  it('filters stale messages by noteId and revision', () => {
    const msg = parseWebViewMessage(
      JSON.stringify({ type: 'changed', noteId: 'n1', revision: 2, content: 'x' }),
    )!;
    expect(isStaleWebViewMessage(msg, 'n1', 3)).toBe(true);
    expect(isStaleWebViewMessage(msg, 'n2', 1)).toBe(true);
    expect(isStaleWebViewMessage(msg, 'n1', 2)).toBe(false);
  });
});
