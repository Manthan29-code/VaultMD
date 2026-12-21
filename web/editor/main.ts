import { defaultKeymap, history, historyKeymap, redo, undo } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState } from '@codemirror/state';
import { EditorView, keymap, placeholder } from '@codemirror/view';
import { tags } from '@lezer/highlight';

interface WebViewTheme {
  isDark: boolean;
  isOled: boolean;
  background: string;
  surface: string;
  surfaceVariant: string;
  text: string;
  mutedText: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  outline: string;
  outlineVariant: string;
  error: string;
  errorContainer: string;
}

interface IncomingMessage {
  type: 'load' | 'setTheme' | 'scrollToHeading' | 'insert' | 'undo' | 'redo' | 'find';
  noteId: string;
  revision: number;
  content?: string;
  theme?: WebViewTheme;
  line?: number;
  text?: string;
}

declare global {
  interface Window {
    ReactNativeWebView?: {
      postMessage(data: string): void;
    };
  }
}

let currentNoteId = '';
let currentRevision = 0;
let suppressChange = false;

const themeCompartment = new Compartment();

function postToApp(payload: Record<string, unknown>) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(payload));
}

function applyRootCssVars(theme: WebViewTheme) {
  const root = document.documentElement;
  root.style.setProperty('--bg', theme.background);
  root.style.setProperty('--surface', theme.surface);
  root.style.setProperty('--text', theme.text);
  root.style.setProperty('--muted', theme.mutedText);
  root.style.setProperty('--primary', theme.primary);
  root.style.setProperty('--primary-container', theme.primaryContainer);
  root.style.setProperty('--outline', theme.outlineVariant);
  document.body.style.backgroundColor = theme.background;
  document.body.style.color = theme.text;
}

function buildCmTheme(theme: WebViewTheme) {
  const editorTheme = EditorView.theme(
    {
      '&': {
        backgroundColor: theme.background,
        color: theme.text,
        height: '100%',
        fontSize: '16px',
      },
      '.cm-scroller': {
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
        lineHeight: '1.6',
        padding: '12px 16px 64px 16px',
        overflow: 'auto',
      },
      '.cm-content': {
        caretColor: theme.primary,
        minHeight: '75vh',
      },
      '&.cm-focused': {
        outline: 'none',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: theme.primary,
        borderLeftWidth: '2px',
      },
      '.cm-selectionBackground, ::selection': {
        backgroundColor: `${theme.primaryContainer} !important`,
      },
      '.cm-activeLine': {
        backgroundColor: theme.isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
      },
      '.cm-gutters': {
        backgroundColor: theme.background,
        color: theme.mutedText,
        border: 'none',
      },
      '.cm-panels': {
        backgroundColor: theme.surface,
        color: theme.text,
        borderBottom: `1px solid ${theme.outlineVariant}`,
      },
    },
    { dark: theme.isDark },
  );

  const highlight = HighlightStyle.define([
    { tag: tags.heading1, fontSize: '1.5em', fontWeight: '700', color: theme.primary },
    { tag: tags.heading2, fontSize: '1.3em', fontWeight: '700', color: theme.primary },
    { tag: tags.heading3, fontSize: '1.15em', fontWeight: '600', color: theme.primary },
    { tag: tags.strong, fontWeight: '700' },
    { tag: tags.emphasis, fontStyle: 'italic' },
    { tag: tags.strikethrough, textDecoration: 'line-through', color: theme.mutedText },
    {
      tag: tags.monospace,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      color: theme.primary,
    },
    { tag: tags.quote, color: theme.mutedText, fontStyle: 'italic' },
    { tag: tags.link, color: theme.primary, textDecoration: 'underline' },
    { tag: tags.url, color: theme.mutedText },
  ]);

  return [editorTheme, syntaxHighlighting(highlight)];
}

const initialTheme: WebViewTheme = {
  isDark: false,
  isOled: false,
  background: '#ffffff',
  surface: '#f5f5f5',
  surfaceVariant: '#e0e2ec',
  text: '#191c20',
  mutedText: '#44474e',
  primary: '#415e91',
  onPrimary: '#ffffff',
  primaryContainer: '#d7e2ff',
  outline: '#74777f',
  outlineVariant: '#c4c6d0',
  error: '#ba1a1a',
  errorContainer: '#ffdad6',
};

const rootEl = document.getElementById('editor');
if (!rootEl) {
  throw new Error('Missing #editor root element');
}

applyRootCssVars(initialTheme);

const view = new EditorView({
  state: EditorState.create({
    doc: '',
    extensions: [
      history(),
      search(),
      markdown(),
      EditorView.lineWrapping,
      placeholder('Start writing Markdown...'),
      keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
      themeCompartment.of(buildCmTheme(initialTheme)),
      EditorView.updateListener.of((update) => {
        if (!update.docChanged || suppressChange) {
          return;
        }
        currentRevision += 1;
        postToApp({
          type: 'changed',
          noteId: currentNoteId,
          revision: currentRevision,
          content: update.state.doc.toString(),
        });
      }),
    ],
  }),
  parent: rootEl,
});

function handleMessage(rawData: unknown) {
  if (typeof rawData !== 'string') return;
  let msg: IncomingMessage;
  try {
    msg = JSON.parse(rawData) as IncomingMessage;
  } catch {
    return;
  }
  if (!msg || typeof msg.type !== 'string') return;

  switch (msg.type) {
    case 'load': {
      currentNoteId = msg.noteId;
      currentRevision = msg.revision;
      if (msg.theme) {
        applyRootCssVars(msg.theme);
        view.dispatch({
          effects: themeCompartment.reconfigure(buildCmTheme(msg.theme)),
        });
      }
      suppressChange = true;
      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: msg.content ?? '',
        },
      });
      suppressChange = false;
      break;
    }
    case 'setTheme': {
      if (msg.theme) {
        applyRootCssVars(msg.theme);
        view.dispatch({
          effects: themeCompartment.reconfigure(buildCmTheme(msg.theme)),
        });
      }
      break;
    }
    case 'insert': {
      if (typeof msg.text !== 'string') break;
      const sel = view.state.selection.main;
      view.dispatch({
        changes: { from: sel.from, to: sel.to, insert: msg.text },
        selection: { anchor: sel.from + msg.text.length },
      });
      view.focus();
      break;
    }
    case 'undo': {
      undo(view);
      break;
    }
    case 'redo': {
      redo(view);
      break;
    }
    case 'find': {
      openSearchPanel(view);
      break;
    }
    case 'scrollToHeading': {
      if (typeof msg.line === 'number' && msg.line >= 1 && msg.line <= view.state.doc.lines) {
        const lineInfo = view.state.doc.line(msg.line);
        view.dispatch({
          selection: { anchor: lineInfo.from },
          effects: EditorView.scrollIntoView(lineInfo.from, { y: 'start' }),
        });
      }
      break;
    }
  }
}

document.addEventListener('message', (event) => {
  handleMessage((event as MessageEvent).data);
});
window.addEventListener('message', (event) => {
  handleMessage(event.data);
});

postToApp({
  type: 'ready',
  noteId: currentNoteId,
  revision: currentRevision,
});
