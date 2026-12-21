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

  it('parses findResults and wikilinkSuggest messages', () => {
    expect(
      parseWebViewMessage(
        JSON.stringify({ type: 'findResults', noteId: 'n1', revision: 4, count: 5, current: 2 }),
      ),
    ).toEqual({
      type: 'findResults',
      noteId: 'n1',
      revision: 4,
      count: 5,
      current: 2,
    });

    expect(
      parseWebViewMessage(
        JSON.stringify({
          type: 'wikilinkSuggest',
          noteId: 'n1',
          revision: 4,
          query: 'arc',
          from: 10,
          to: 15,
        }),
      ),
    ).toEqual({
      type: 'wikilinkSuggest',
      noteId: 'n1',
      revision: 4,
      query: 'arc',
      from: 10,
      to: 15,
    });
  });

  it('parses exportHtml, openDiagram, and diagramExportData messages', () => {
    expect(
      parseWebViewMessage(
        JSON.stringify({ type: 'exportHtml', noteId: 'n1', revision: 2, html: '<p>hi</p>' }),
      ),
    ).toEqual({ type: 'exportHtml', noteId: 'n1', revision: 2, html: '<p>hi</p>' });

    expect(
      parseWebViewMessage(
        JSON.stringify({
          type: 'openDiagram',
          noteId: 'n1',
          revision: 2,
          index: 0,
          kind: 'mermaid',
          source: 'graph TD; A-->B;',
          svg: '<svg></svg>',
        }),
      ),
    ).toEqual({
      type: 'openDiagram',
      noteId: 'n1',
      revision: 2,
      index: 0,
      kind: 'mermaid',
      source: 'graph TD; A-->B;',
      svg: '<svg></svg>',
    });

    expect(
      parseWebViewMessage(
        JSON.stringify({
          type: 'diagramExportData',
          noteId: 'n1',
          revision: 1,
          format: 'png',
          data: 'data:image/png;base64,AAA=',
        }),
      ),
    ).toEqual({
      type: 'diagramExportData',
      noteId: 'n1',
      revision: 1,
      format: 'png',
      data: 'data:image/png;base64,AAA=',
    });
  });
});
