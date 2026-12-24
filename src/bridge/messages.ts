import type { WebViewThemePayload } from '@/theme';

export interface HeadingItem {
  level: number;
  text: string;
  line: number;
}

export type DiagramKind = 'mermaid' | 'graphviz' | 'svg';

export type AppToWebViewMessage =
  | {
      type: 'load';
      noteId: string;
      revision: number;
      content: string;
      theme?: WebViewThemePayload;
      assets?: Record<string, string>;
      allowRemoteImages?: boolean;
    }
  | {
      type: 'setAllowRemoteImages';
      noteId: string;
      revision: number;
      allowRemoteImages: boolean;
    }
  | {
      type: 'setTheme';
      noteId: string;
      revision: number;
      theme: WebViewThemePayload;
    }
  | {
      type: 'scrollToHeading';
      noteId: string;
      revision: number;
      line: number;
    }
  | {
      type: 'insert';
      noteId: string;
      revision: number;
      text?: string;
      mode?: 'text' | 'wrap' | 'linePrefix' | 'cycleHeading' | 'replaceRange';
      prefix?: string;
      suffix?: string;
      placeholder?: string;
      from?: number;
      to?: number;
    }
  | {
      type: 'undo';
      noteId: string;
      revision: number;
    }
  | {
      type: 'redo';
      noteId: string;
      revision: number;
    }
  | {
      type: 'find';
      noteId: string;
      revision: number;
      action?: 'open' | 'query' | 'next' | 'prev' | 'replace' | 'replaceAll' | 'clear';
      query?: string;
      replace?: string;
    }
  | {
      type: 'prepareExport';
      noteId: string;
      revision: number;
    }
  | {
      type: 'loadDiagram';
      noteId: string;
      revision: number;
      kind: DiagramKind;
      source: string;
      svg?: string;
      theme: WebViewThemePayload;
    }
  | {
      type: 'exportDiagram';
      noteId: string;
      revision: number;
      format: 'png' | 'svg';
    };

export type WebViewToAppMessage =
  | {
      type: 'ready';
      noteId: string;
      revision: number;
    }
  | {
      type: 'changed';
      noteId: string;
      revision: number;
      content: string;
    }
  | {
      type: 'toggleTask';
      noteId: string;
      revision: number;
      line: number;
      checked: boolean;
    }
  | {
      type: 'openLink';
      noteId: string;
      revision: number;
      href: string;
    }
  | {
      type: 'openDiagram';
      noteId: string;
      revision: number;
      index: number;
      kind: string;
      source: string;
      svg?: string;
    }
  | {
      type: 'openImage';
      noteId: string;
      revision: number;
      src: string;
      alt: string;
    }
  | {
      type: 'copyCode';
      noteId: string;
      revision: number;
      code: string;
    }
  | {
      type: 'headings';
      noteId: string;
      revision: number;
      headings: HeadingItem[];
    }
  | {
      type: 'findResults';
      noteId: string;
      revision: number;
      count: number;
      current: number;
    }
  | {
      type: 'wikilinkSuggest';
      noteId: string;
      revision: number;
      query: string | null;
      from: number;
      to: number;
    }
  | {
      type: 'exportHtml';
      noteId: string;
      revision: number;
      html: string;
    }
  | {
      type: 'diagramExportData';
      noteId: string;
      revision: number;
      format: 'png' | 'svg';
      data: string;
    }
  | {
      type: 'renderDone';
      noteId: string;
      revision: number;
    }
  | {
      type: 'error';
      noteId: string;
      revision: number;
      message: string;
    };

const VALID_WEBVIEW_MESSAGE_TYPES = new Set([
  'ready',
  'changed',
  'toggleTask',
  'openLink',
  'openDiagram',
  'openImage',
  'copyCode',
  'headings',
  'findResults',
  'wikilinkSuggest',
  'exportHtml',
  'diagramExportData',
  'renderDone',
  'error',
]);

export function parseWebViewMessage(raw: string): WebViewToAppMessage | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }

    const candidate = parsed as Record<string, unknown>;
    if (
      typeof candidate.type !== 'string' ||
      !VALID_WEBVIEW_MESSAGE_TYPES.has(candidate.type) ||
      typeof candidate.noteId !== 'string' ||
      typeof candidate.revision !== 'number' ||
      !Number.isFinite(candidate.revision)
    ) {
      return null;
    }

    switch (candidate.type) {
      case 'ready':
      case 'renderDone':
        return {
          type: candidate.type,
          noteId: candidate.noteId,
          revision: candidate.revision,
        };
      case 'changed':
        if (typeof candidate.content !== 'string') return null;
        return {
          type: 'changed',
          noteId: candidate.noteId,
          revision: candidate.revision,
          content: candidate.content,
        };
      case 'toggleTask':
        if (typeof candidate.line !== 'number' || typeof candidate.checked !== 'boolean') {
          return null;
        }
        return {
          type: 'toggleTask',
          noteId: candidate.noteId,
          revision: candidate.revision,
          line: candidate.line,
          checked: candidate.checked,
        };
      case 'openLink':
        if (typeof candidate.href !== 'string') return null;
        return {
          type: 'openLink',
          noteId: candidate.noteId,
          revision: candidate.revision,
          href: candidate.href,
        };
      case 'openDiagram':
        if (
          typeof candidate.index !== 'number' ||
          typeof candidate.kind !== 'string' ||
          typeof candidate.source !== 'string'
        ) {
          return null;
        }
        return {
          type: 'openDiagram',
          noteId: candidate.noteId,
          revision: candidate.revision,
          index: candidate.index,
          kind: candidate.kind,
          source: candidate.source,
          svg: typeof candidate.svg === 'string' ? candidate.svg : undefined,
        };
      case 'openImage':
        if (typeof candidate.src !== 'string') {
          return null;
        }
        return {
          type: 'openImage',
          noteId: candidate.noteId,
          revision: candidate.revision,
          src: candidate.src,
          alt: typeof candidate.alt === 'string' ? candidate.alt : 'Image',
        };
      case 'copyCode':
        if (typeof candidate.code !== 'string') return null;
        return {
          type: 'copyCode',
          noteId: candidate.noteId,
          revision: candidate.revision,
          code: candidate.code,
        };
      case 'headings':
        if (!Array.isArray(candidate.headings)) return null;
        return {
          type: 'headings',
          noteId: candidate.noteId,
          revision: candidate.revision,
          headings: candidate.headings as HeadingItem[],
        };
      case 'findResults':
        if (typeof candidate.count !== 'number' || typeof candidate.current !== 'number') {
          return null;
        }
        return {
          type: 'findResults',
          noteId: candidate.noteId,
          revision: candidate.revision,
          count: candidate.count,
          current: candidate.current,
        };
      case 'wikilinkSuggest':
        if (
          (candidate.query !== null && typeof candidate.query !== 'string') ||
          typeof candidate.from !== 'number' ||
          typeof candidate.to !== 'number'
        ) {
          return null;
        }
        return {
          type: 'wikilinkSuggest',
          noteId: candidate.noteId,
          revision: candidate.revision,
          query: candidate.query,
          from: candidate.from,
          to: candidate.to,
        };
      case 'exportHtml':
        if (typeof candidate.html !== 'string') return null;
        return {
          type: 'exportHtml',
          noteId: candidate.noteId,
          revision: candidate.revision,
          html: candidate.html,
        };
      case 'diagramExportData':
        if (
          (candidate.format !== 'png' && candidate.format !== 'svg') ||
          typeof candidate.data !== 'string'
        ) {
          return null;
        }
        return {
          type: 'diagramExportData',
          noteId: candidate.noteId,
          revision: candidate.revision,
          format: candidate.format,
          data: candidate.data,
        };
      case 'error':
        if (typeof candidate.message !== 'string') return null;
        return {
          type: 'error',
          noteId: candidate.noteId,
          revision: candidate.revision,
          message: candidate.message,
        };
      default:
        return null;
    }
  } catch {
    return null;
  }
}

export function isStaleWebViewMessage(
  msg: WebViewToAppMessage,
  activeNoteId: string,
  minAcceptedRevision: number,
): boolean {
  if (msg.noteId !== activeNoteId && msg.noteId !== '') {
    return true;
  }
  return msg.revision < minAcceptedRevision;
}
