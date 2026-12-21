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

function postToApp(payload: Record<string, unknown>) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(payload));
}

const md = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: false,
  breaks: false,
});

// Strip YAML frontmatter block from preview rendering in Part 1
function stripFrontmatter(source: string): string {
  return source.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '');
}

// Replace remote images with offline placeholder to preserve zero-network privacy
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

  const escapedAlt = md.utils.escapeHtml(alt);
  const escapedSrc = md.utils.escapeHtml(src);
  return `<span class="remote-img-placeholder" data-src="${escapedSrc}">Remote image blocked offline: ${escapedAlt}</span>`;
};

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
  const rawHtml = md.render(stripFrontmatter(markdownText));
  const cleanHtml = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'style'],
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|note):|data:image\/)/i,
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
  const anchor = target?.closest('a');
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
