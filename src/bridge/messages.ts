import type { WebViewThemePayload } from '@/theme';

export interface HeadingItem {
  level: number;
  text: string;
  line: number;
}

export type AppToWebViewMessage =
  | {
      type: 'load';
      noteId: string;
      revision: number;
      content: string;
      theme?: WebViewThemePayload;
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
      text: string;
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
      query?: string;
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
  'copyCode',
  'headings',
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
