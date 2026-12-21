import { defaultKeymap, history, historyKeymap, redo, undo } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import {
  findNext,
  findPrevious,
  getSearchQuery,
  openSearchPanel,
  replaceAll,
  replaceNext,
  search,
  SearchQuery,
  searchKeymap,
  setSearchQuery,
} from '@codemirror/search';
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
  mode?: 'text' | 'wrap' | 'linePrefix' | 'cycleHeading' | 'replaceRange';
  prefix?: string;
  suffix?: string;
  placeholder?: string;
  from?: number;
  to?: number;
  action?: 'open' | 'query' | 'next' | 'prev' | 'replace' | 'replaceAll' | 'clear';
  query?: string;
  replace?: string;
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
let lastSuggestOpen = false;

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
      '.cm-searchMatch': {
        backgroundColor: theme.primaryContainer,
        outline: `1px solid ${theme.primary}`,
      },
      '.cm-searchMatch.cm-searchMatch-selected': {
        backgroundColor: theme.primary,
        color: theme.onPrimary,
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

function checkWikilinkSuggest(editorView: EditorView) {
  const sel = editorView.state.selection.main;
  if (!sel.empty) {
    if (lastSuggestOpen) {
      lastSuggestOpen = false;
      postToApp({
        type: 'wikilinkSuggest',
        noteId: currentNoteId,
        revision: currentRevision,
        query: null,
        from: 0,
        to: 0,
      });
    }
    return;
  }

  const line = editorView.state.doc.lineAt(sel.from);
  const before = line.text.slice(0, sel.from - line.from);
  const match = before.match(/\[\[([^[\]\n|]*)$/);
  if (match && match.index !== undefined) {
    lastSuggestOpen = true;
    postToApp({
      type: 'wikilinkSuggest',
      noteId: currentNoteId,
      revision: currentRevision,
      query: match[1],
      from: line.from + match.index,
      to: sel.from,
    });
  } else if (lastSuggestOpen) {
    lastSuggestOpen = false;
    postToApp({
      type: 'wikilinkSuggest',
      noteId: currentNoteId,
      revision: currentRevision,
      query: null,
      from: 0,
      to: 0,
    });
  }
}

function reportFindResults(editorView: EditorView) {
  const query = getSearchQuery(editorView.state);
  if (!query.search) {
    postToApp({
      type: 'findResults',
      noteId: currentNoteId,
      revision: currentRevision,
      count: 0,
      current: 0,
    });
    return;
  }

  const sel = editorView.state.selection.main;
  let count = 0;
  let current = 0;
  const cursor = query.getCursor(editorView.state.doc);
  let next = cursor.next();
  while (!next.done) {
    count += 1;
    if (next.value.from === sel.from && next.value.to === sel.to) {
      current = count;
    } else if (current === 0 && next.value.from >= sel.from) {
      current = count;
    }
    if (count >= 2000) break;
    next = cursor.next();
  }

  postToApp({
    type: 'findResults',
    noteId: currentNoteId,
    revision: currentRevision,
    count,
    current,
  });
}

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
        if (update.docChanged && !suppressChange) {
          currentRevision += 1;
          postToApp({
            type: 'changed',
            noteId: currentNoteId,
            revision: currentRevision,
            content: update.state.doc.toString(),
          });
        }
        if ((update.docChanged || update.selectionSet) && !suppressChange) {
          checkWikilinkSuggest(update.view);
        }
      }),
    ],
  }),
  parent: rootEl,
});

function handleInsert(msg: IncomingMessage) {
  const sel = view.state.selection.main;
  const mode = msg.mode ?? 'text';

  if (mode === 'replaceRange' && typeof msg.from === 'number' && typeof msg.to === 'number') {
    const insertText = msg.text ?? '';
    const clampedFrom = Math.max(0, Math.min(msg.from, view.state.doc.length));
    const clampedTo = Math.max(clampedFrom, Math.min(msg.to, view.state.doc.length));
    view.dispatch({
      changes: { from: clampedFrom, to: clampedTo, insert: insertText },
      selection: { anchor: clampedFrom + insertText.length },
    });
    view.focus();
    return;
  }

  if (mode === 'wrap') {
    const prefix = msg.prefix ?? '';
    const suffix = msg.suffix ?? prefix;
    if (!sel.empty) {
      const selected = view.state.sliceDoc(sel.from, sel.to);
      const wrapped = `${prefix}${selected}${suffix}`;
      view.dispatch({
        changes: { from: sel.from, to: sel.to, insert: wrapped },
        selection: {
          anchor: sel.from + prefix.length,
          head: sel.from + prefix.length + selected.length,
        },
      });
    } else {
      const ph = msg.placeholder ?? '';
      const inserted = `${prefix}${ph}${suffix}`;
      view.dispatch({
        changes: { from: sel.from, to: sel.to, insert: inserted },
        selection: {
          anchor: sel.from + prefix.length,
          head: sel.from + prefix.length + ph.length,
        },
      });
    }
    view.focus();
    return;
  }

  if (mode === 'linePrefix') {
    const prefix = msg.prefix ?? '';
    const line = view.state.doc.lineAt(sel.from);
    if (line.text.startsWith(prefix)) {
      view.dispatch({
        changes: { from: line.from, to: line.from + prefix.length, insert: '' },
      });
    } else {
      view.dispatch({
        changes: { from: line.from, to: line.from, insert: prefix },
        selection: { anchor: sel.from + prefix.length },
      });
    }
    view.focus();
    return;
  }

  if (mode === 'cycleHeading') {
    const line = view.state.doc.lineAt(sel.from);
    const hMatch = line.text.match(/^(#{1,3})\s+/);
    let nextPrefix = '# ';
    let removeLen = 0;
    if (hMatch) {
      removeLen = hMatch[0].length;
      if (hMatch[1].length === 1) nextPrefix = '## ';
      else if (hMatch[1].length === 2) nextPrefix = '### ';
      else nextPrefix = '';
    }
    view.dispatch({
      changes: { from: line.from, to: line.from + removeLen, insert: nextPrefix },
      selection: { anchor: line.from + nextPrefix.length },
    });
    view.focus();
    return;
  }

  if (typeof msg.text === 'string') {
    view.dispatch({
      changes: { from: sel.from, to: sel.to, insert: msg.text },
      selection: { anchor: sel.from + msg.text.length },
    });
    view.focus();
  }
}

function handleFind(msg: IncomingMessage) {
  const action = msg.action ?? 'open';
  if (action === 'open') {
    openSearchPanel(view);
    return;
  }
  if (action === 'clear') {
    view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: '' })) });
    reportFindResults(view);
    return;
  }

  const prev = getSearchQuery(view.state);
  const nextQuery = new SearchQuery({
    search: msg.query !== undefined ? msg.query : prev.search,
    replace: msg.replace !== undefined ? msg.replace : prev.replace,
    caseSensitive: false,
  });

  if (action === 'query') {
    view.dispatch({ effects: setSearchQuery.of(nextQuery) });
    if (nextQuery.search) {
      findNext(view);
    }
    reportFindResults(view);
    return;
  }

  view.dispatch({ effects: setSearchQuery.of(nextQuery) });
  if (action === 'next') {
    findNext(view);
  } else if (action === 'prev') {
    findPrevious(view);
  } else if (action === 'replace') {
    replaceNext(view);
  } else if (action === 'replaceAll') {
    replaceAll(view);
  }
  reportFindResults(view);
}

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
      lastSuggestOpen = false;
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
      handleInsert(msg);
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
      handleFind(msg);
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
