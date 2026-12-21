import DOMPurify from 'dompurify';
import MarkdownIt from 'markdown-it';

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
  type: 'load' | 'setTheme' | 'scrollToHeading';
  noteId: string;
  revision: number;
  content?: string;
  theme?: WebViewTheme;
  assets?: Record<string, string>;
  line?: number;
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
let currentAssets: Record<string, string> = {};

function postToApp(payload: Record<string, unknown>) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(payload));
}

const md = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: false,
  breaks: false,
});

// Inline rule for [[Target]] and [[Target|Alias]] wikilinks (automatically skips code spans/fences)
md.inline.ruler.push('wikilink', (state, silent) => {
  const start = state.pos;
  if (state.src.charCodeAt(start) !== 0x5b || state.src.charCodeAt(start + 1) !== 0x5b) {
    return false;
  }

  const closeIdx = state.src.indexOf(']]', start + 2);
  if (closeIdx === -1) {
    return false;
  }

  const inner = state.src.slice(start + 2, closeIdx);
  if (!inner || inner.includes('\n') || inner.includes('[')) {
    return false;
  }

  if (silent) {
    return true;
  }

  const pipeIdx = inner.indexOf('|');
  const target = (pipeIdx === -1 ? inner : inner.slice(0, pipeIdx)).trim();
  const label = (pipeIdx === -1 ? inner : inner.slice(pipeIdx + 1)).trim() || target;

  if (!target) {
    return false;
  }

  const openToken = state.push('link_open', 'a', 1);
  openToken.attrSet('href', `note-title://${encodeURIComponent(target)}`);
  openToken.attrSet('class', 'wikilink');

  const textToken = state.push('text', '', 0);
  textToken.content = label;

  state.push('link_close', 'a', -1);
  state.pos = closeIdx + 2;
  return true;
});

// Strip YAML frontmatter while keeping exact 1-based source line numbers for checklists
function prepareFrontmatterLines(source: string): { text: string; lineOffset: number } {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    return { text: source, lineOffset: 0 };
  }
  const fmLines = match[0].split(/\r?\n/).length - 1;
  return {
    text: source.slice(match[0].length),
    lineOffset: fmLines,
  };
}

let activeLineOffset = 0;

// Task list transformer (sets 1-based source line on each checkbox)
md.core.ruler.after('inline', 'task_lists', (state) => {
  const tokens = state.tokens;
  for (let i = 2; i < tokens.length; i += 1) {
    const inlineToken = tokens[i];
    if (inlineToken.type !== 'inline') continue;
    if (tokens[i - 1]?.type !== 'paragraph_open') continue;
    if (tokens[i - 2]?.type !== 'list_item_open') continue;

    const match = inlineToken.content.match(/^\[([ xX])\]\s+/);
    if (!match) continue;

    const checked = match[1].toLowerCase() === 'x';
    const mapStart = tokens[i - 2].map?.[0] ?? inlineToken.map?.[0] ?? 0;
    const sourceLine = mapStart + activeLineOffset + 1;

    // Trim "[ ] " from first child text token
    if (inlineToken.children && inlineToken.children.length > 0) {
      const firstChild = inlineToken.children[0];
      if (firstChild.type === 'text') {
        firstChild.content = firstChild.content.slice(match[0].length);
      }
      const checkboxToken = new state.Token('html_inline', '', 0);
      checkboxToken.content = `<input type="checkbox" class="task-checkbox" data-line="${sourceLine}"${checked ? ' checked' : ''} /> `;
      inlineToken.children.unshift(checkboxToken);
    }

    tokens[i - 2].attrJoin('class', 'task-list-item');
  }
});

// Resolve asset:// from preloaded data: map; block remote images with offline placeholder
const defaultImageRule =
  md.renderer.rules.image ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

md.renderer.rules.image = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const src = String(token.attrGet('src') ?? '');
  const alt = String(token.content || token.attrGet('alt') || 'Image');

  if (src.startsWith('data:')) {
    return defaultImageRule(tokens, idx, options, env, self);
  }

  if (src.startsWith('asset://')) {
    const assetId = src.slice('asset://'.length);
    const resolvedDataUri = currentAssets[assetId];
    if (resolvedDataUri) {
      const escapedAlt = md.utils.escapeHtml(alt);
      return `<img src="${resolvedDataUri}" alt="${escapedAlt}" />`;
    }
    const escapedAlt = md.utils.escapeHtml(alt);
    return `<span class="remote-img-placeholder">Missing local image: ${escapedAlt}</span>`;
  }

  const escapedAlt = md.utils.escapeHtml(alt);
  const escapedSrc = md.utils.escapeHtml(src);
  return `<span class="remote-img-placeholder" data-src="${escapedSrc}">Remote image blocked offline: ${escapedAlt}</span>`;
};

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'INPUT') {
    if (node.getAttribute('type') !== 'checkbox') {
      node.remove();
      return;
    }
    node.setAttribute('class', 'task-checkbox');
  }
});

function applyTheme(theme: WebViewTheme) {
  const root = document.documentElement;
  root.style.setProperty('--bg', theme.background);
  root.style.setProperty('--surface', theme.surface);
  root.style.setProperty('--surface-variant', theme.surfaceVariant);
  root.style.setProperty('--text', theme.text);
  root.style.setProperty('--muted', theme.mutedText);
  root.style.setProperty('--primary', theme.primary);
  root.style.setProperty('--primary-container', theme.primaryContainer);
  root.style.setProperty('--outline', theme.outlineVariant);
  document.body.style.backgroundColor = theme.background;
  document.body.style.color = theme.text;
}

const contentEl = document.getElementById('content');
if (!contentEl) {
  throw new Error('Missing #content root element');
}
const rootEl: HTMLElement = contentEl;

function renderMarkdown(markdownText: string) {
  const prepared = prepareFrontmatterLines(markdownText);
  activeLineOffset = prepared.lineOffset;
  const rawHtml = md.render(prepared.text);

  const cleanHtml = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    ADD_TAGS: ['input'],
    ADD_ATTR: ['type', 'checked', 'data-line', 'class'],
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'style'],
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|note|note-title):|data:image\/)/i,
  });

  rootEl.innerHTML = cleanHtml;
  postToApp({
    type: 'renderDone',
    noteId: currentNoteId,
    revision: currentRevision,
  });
}

rootEl.addEventListener('click', (event) => {
  const target = event.target as HTMLElement | null;
  if (!target) return;

  if (target instanceof HTMLInputElement && target.classList.contains('task-checkbox')) {
    const lineAttr = target.getAttribute('data-line');
    const line = lineAttr ? Number.parseInt(lineAttr, 10) : NaN;
    if (Number.isFinite(line) && line > 0) {
      postToApp({
        type: 'toggleTask',
        noteId: currentNoteId,
        revision: currentRevision,
        line,
        checked: target.checked,
      });
    }
    return;
  }

  const anchor = target.closest('a');
  if (!anchor) return;

  const href = anchor.getAttribute('href');
  if (!href) return;

  event.preventDefault();
  postToApp({
    type: 'openLink',
    noteId: currentNoteId,
    revision: currentRevision,
    href,
  });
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
      currentAssets = msg.assets ?? {};
      if (msg.theme) {
        applyTheme(msg.theme);
      }
      renderMarkdown(msg.content ?? '');
      break;
    }
    case 'setTheme': {
      if (msg.theme) {
        applyTheme(msg.theme);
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
