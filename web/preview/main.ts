import { instance as vizInstance } from '@viz-js/viz';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/common';
import katex from 'katex';
import MarkdownIt from 'markdown-it';
import footnote from 'markdown-it-footnote';
import texmath from 'markdown-it-texmath';
import { initialize as mermaidInitialize, render as mermaidRender } from 'mermaid';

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
  type: 'load' | 'setTheme' | 'setAllowRemoteImages' | 'scrollToHeading' | 'prepareExport';
  noteId: string;
  revision: number;
  content?: string;
  theme?: WebViewTheme;
  assets?: Record<string, string>;
  allowRemoteImages?: boolean;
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
let currentContent = '';
let currentAssets: Record<string, string> = {};
let allowRemoteImages = false;
let currentTheme: WebViewTheme = {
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

let diagramSources: { kind: 'mermaid' | 'graphviz' | 'svg'; source: string }[] = [];
let renderedSvgs: Record<number, string> = {};
let codeBlocks: string[] = [];
let renderSeq = 0;
let vizPromise: ReturnType<typeof vizInstance> | null = null;
let observer: IntersectionObserver | null = null;

function getViz() {
  if (!vizPromise) {
    vizPromise = vizInstance();
  }
  return vizPromise;
}

function postToApp(payload: Record<string, unknown>) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(payload));
}

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: false,
  breaks: false,
});

md.use(footnote);
md.use(texmath, {
  engine: katex,
  delimiters: 'dollars',
  katexOptions: { throwOnError: false },
});

// Inline rule for [[Target]] and [[Target|Alias]] wikilinks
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

// Attach 1-based source line numbers to H1-H3 headings for Outline scroll sync
const defaultHeadingOpen =
  md.renderer.rules.heading_open ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

md.renderer.rules.heading_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  if (token.map && (token.tag === 'h1' || token.tag === 'h2' || token.tag === 'h3')) {
    const line = token.map[0] + activeLineOffset + 1;
    token.attrSet('data-source-line', String(line));
  }
  return defaultHeadingOpen(tokens, idx, options, env, self);
};

// Task list transformer (1-based source line on each checkbox)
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

    if (inlineToken.children && inlineToken.children.length > 0) {
      const firstChild = inlineToken.children[0];
      if (firstChild.type === 'text') {
        firstChild.content = firstChild.content.slice(match[0].length);
      }
      const checkboxToken = new state.Token('html_inline', '', 0);
      checkboxToken.content = `<button type="button" class="task-checkbox${checked ? ' is-checked' : ''}" role="checkbox" aria-checked="${checked ? 'true' : 'false'}" aria-label="Toggle task" data-line="${sourceLine}"></button>`;
      inlineToken.children.unshift(checkboxToken);
    }

    tokens[i - 2].attrJoin('class', 'task-list-item');
  }
});

// Custom fence renderer: Mermaid, Graphviz, SVG, highlighted code blocks, and ASCII art
md.renderer.rules.fence = (tokens, idx) => {
  const token = tokens[idx];
  const info = token.info.trim();
  const lang = (info.split(/\s+/)[0] ?? '').toLowerCase();
  const raw = token.content;

  if (lang === 'mermaid' || lang === 'graphviz' || lang === 'dot' || lang === 'svg') {
    const kind: 'mermaid' | 'graphviz' | 'svg' =
      lang === 'dot' ? 'graphviz' : (lang as 'mermaid' | 'graphviz' | 'svg');
    const diagramIdx = diagramSources.length;
    diagramSources.push({ kind, source: raw });
    const badge = kind === 'graphviz' ? 'GRAPHVIZ' : kind.toUpperCase();
    return (
      `<div class="diagram-card" data-diagram-index="${diagramIdx}" data-diagram-kind="${kind}">` +
      `<div class="diagram-header">` +
      `<span class="diagram-badge">${badge}</span>` +
      `<button type="button" class="diagram-expand-btn" data-expand-index="${diagramIdx}">Expand</button>` +
      `</div>` +
      `<div class="diagram-body"><div class="diagram-loading">Loading diagram…</div></div>` +
      `</div>`
    );
  }

  const codeIdx = codeBlocks.length;
  codeBlocks.push(raw);

  const isPlain =
    !lang || lang === 'text' || lang === 'txt' || lang === 'ascii' || lang === 'art';
  let highlightedHtml = '';

  if (!isPlain && hljs.getLanguage(lang)) {
    try {
      highlightedHtml = hljs.highlight(raw, { language: lang, ignoreIllegals: true }).value;
    } catch {
      highlightedHtml = md.utils.escapeHtml(raw);
    }
  } else {
    highlightedHtml = md.utils.escapeHtml(raw);
  }

  const label = lang ? md.utils.escapeHtml(lang.toUpperCase()) : 'TEXT';
  return (
    `<div class="code-card">` +
    `<div class="code-header">` +
    `<span class="code-badge">${label}</span>` +
    `<button type="button" class="code-copy-btn" data-code-index="${codeIdx}">Copy</button>` +
    `</div>` +
    `<pre><code class="${isPlain ? 'code-plain' : `hljs language-${md.utils.escapeHtml(lang)}`}">${highlightedHtml}</code></pre>` +
    `</div>`
  );
};

// Resolve asset:// images and block remote images offline
const defaultImageRule =
  md.renderer.rules.image ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

md.renderer.rules.image = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const src = String(token.attrGet('src') ?? '');
  const alt = String(token.content || token.attrGet('alt') || 'Image');

  if (src.startsWith('data:image/')) {
    return defaultImageRule(tokens, idx, options, env, self);
  }

  if (allowRemoteImages && /^https?:\/\//i.test(src)) {
    const escapedAlt = md.utils.escapeHtml(alt);
    const escapedSrc = md.utils.escapeHtml(src);
    return `<img src="${escapedSrc}" alt="${escapedAlt}" />`;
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

  // Block any raw HTML <img> pointing to remote URLs unless allowRemoteImages is enabled
  if (node.tagName === 'IMG') {
    const src = node.getAttribute('src') ?? '';
    const isDataImage = src.startsWith('data:image/');
    const isAllowedRemote = allowRemoteImages && /^https?:\/\//i.test(src);
    if (!isDataImage && !isAllowedRemote) {
      const alt = node.getAttribute('alt') || 'Image';
      const span = document.createElement('span');
      span.className = 'remote-img-placeholder';
      span.textContent = `Remote image blocked offline: ${alt}`;
      node.replaceWith(span);
    }
  }

  // Strip inline style attributes everywhere except inside KaTeX math and SVG diagrams
  if (
    node.hasAttribute('style') &&
    !node.closest('.katex') &&
    node.namespaceURI !== 'http://www.w3.org/2000/svg'
  ) {
    node.removeAttribute('style');
  }

  // Strip unsafe href/xlink:href inside SVG elements
  const href = node.getAttribute('href') ?? node.getAttribute('xlink:href');
  if (href && node.namespaceURI === 'http://www.w3.org/2000/svg') {
    if (!href.startsWith('#')) {
      node.removeAttribute('href');
      node.removeAttribute('xlink:href');
    }
  }
});

const SANITIZE_CONFIG = {
  USE_PROFILES: { html: true, svg: true, svgFilters: true },
  ADD_TAGS: ['button', 'input', 'details', 'summary'],
  ADD_ATTR: [
    'type',
    'checked',
    'role',
    'aria-checked',
    'aria-label',
    'data-line',
    'data-source-line',
    'data-diagram-index',
    'data-diagram-kind',
    'data-expand-index',
    'data-code-index',
    'open',
    'class',
  ],
  FORBID_TAGS: [
    'script',
    'style',
    'iframe',
    'object',
    'embed',
    'form',
    'link',
    'meta',
    'foreignObject',
    'animate',
    'set',
  ],
  FORBID_ATTR: [
    'onerror',
    'onload',
    'onclick',
    'onmouseover',
    'onfocus',
    'onblur',
  ],
  ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|note|note-title):|data:image\/)/i,
};

function sanitizeDiagramSvg(rawSvg: string): string {
  return DOMPurify.sanitize(rawSvg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'foreignObject', 'animate', 'set'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
  });
}

function applyTheme(theme: WebViewTheme) {
  currentTheme = theme;
  const root = document.documentElement;
  root.classList.toggle('dark', theme.isDark);
  root.style.setProperty('--bg', theme.background);
  root.style.setProperty('--surface', theme.surface);
  root.style.setProperty('--surface-variant', theme.surfaceVariant);
  root.style.setProperty('--text', theme.text);
  root.style.setProperty('--muted', theme.mutedText);
  root.style.setProperty('--primary', theme.primary);
  root.style.setProperty('--on-primary', theme.onPrimary);
  root.style.setProperty('--primary-container', theme.primaryContainer);
  root.style.setProperty('--outline', theme.outlineVariant);
  root.style.setProperty('--error', theme.error);
  root.style.setProperty('--error-container', theme.errorContainer);
  document.body.style.backgroundColor = theme.background;
  document.body.style.color = theme.text;
}

const contentEl = document.getElementById('content');
if (!contentEl) {
  throw new Error('Missing #content root element');
}
const rootEl: HTMLElement = contentEl;

function transformCallouts(container: HTMLElement) {
  const quotes = container.querySelectorAll('blockquote');
  for (const bq of Array.from(quotes)) {
    const firstP = bq.querySelector('p');
    if (!firstP) continue;
    const text = firstP.textContent ?? '';
    const match = text.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\s+(.*))?/i);
    if (!match) continue;

    const kind = match[1].toUpperCase();
    const customTitle = (match[2] ?? '').trim();

    // Remove the [!KIND] marker from the first paragraph's first text node
    const walker = document.createTreeWalker(firstP, NodeFilter.SHOW_TEXT);
    const firstTextNode = walker.nextNode();
    if (firstTextNode && firstTextNode.textContent) {
      firstTextNode.textContent = firstTextNode.textContent.replace(
        /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*\r?\n?/i,
        '',
      );
      if (!firstTextNode.textContent.trim() && firstP.childNodes.length === 1) {
        firstP.remove();
      }
    }

    const callout = document.createElement('div');
    callout.className = `callout callout-${kind.toLowerCase()}`;
    const titleEl = document.createElement('div');
    titleEl.className = 'callout-title';
    titleEl.textContent = customTitle || kind;
    callout.appendChild(titleEl);

    while (bq.firstChild) {
      callout.appendChild(bq.firstChild);
    }
    bq.replaceWith(callout);
  }
}

async function renderDiagramCard(cardEl: HTMLElement, isDarkMode: boolean): Promise<void> {
  const idxAttr = cardEl.getAttribute('data-diagram-index');
  if (!idxAttr) return;
  const idx = Number.parseInt(idxAttr, 10);
  const entry = diagramSources[idx];
  const bodyEl = cardEl.querySelector('.diagram-body') as HTMLElement | null;
  if (!entry || !bodyEl) return;

  if (cardEl.dataset.renderedTheme === (isDarkMode ? 'dark' : 'light')) {
    return;
  }

  try {
    let cleanSvg = '';
    if (entry.kind === 'mermaid') {
      mermaidInitialize({
        startOnLoad: false,
        securityLevel: 'strict',
        htmlLabels: false,
        flowchart: { htmlLabels: false },
        theme: isDarkMode ? 'dark' : 'default',
      } as Parameters<typeof mermaidInitialize>[0]);
      renderSeq += 1;
      const { svg } = await mermaidRender(`vaultmd-mmd-${renderSeq}`, entry.source);
      cleanSvg = sanitizeDiagramSvg(svg);
    } else if (entry.kind === 'graphviz') {
      const viz = await getViz();
      const svgEl = viz.renderSVGElement(entry.source);
      cleanSvg = sanitizeDiagramSvg(svgEl.outerHTML);
    } else {
      cleanSvg = sanitizeDiagramSvg(entry.source);
    }

    if (!cleanSvg.trim()) {
      throw new Error('Empty or disallowed SVG content');
    }

    bodyEl.innerHTML = cleanSvg;
    renderedSvgs[idx] = cleanSvg;
    cardEl.dataset.renderedTheme = isDarkMode ? 'dark' : 'light';
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Diagram syntax error';
    const errDiv = document.createElement('div');
    errDiv.className = 'diagram-error';
    errDiv.textContent = `Diagram error (${entry.kind}): ${msg}`;
    bodyEl.replaceChildren(errDiv);
    cardEl.dataset.renderedTheme = isDarkMode ? 'dark' : 'light';
  }
}

function setupDiagramObserver() {
  if (observer) {
    observer.disconnect();
    observer = null;
  }

  const cards = Array.from(rootEl.querySelectorAll<HTMLElement>('.diagram-card'));
  if (cards.length === 0) {
    return;
  }

  if (typeof IntersectionObserver === 'undefined') {
    for (const card of cards) {
      void renderDiagramCard(card, currentTheme.isDark);
    }
    return;
  }

  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const el = entry.target as HTMLElement;
          observer?.unobserve(el);
          void renderDiagramCard(el, currentTheme.isDark);
        }
      }
    },
    { rootMargin: '250px 0px' },
  );

  for (const card of cards) {
    observer.observe(card);
  }
}

function wrapTables() {
  const tables = rootEl.querySelectorAll('table');
  for (const table of Array.from(tables)) {
    if (table.parentElement?.classList.contains('table-scroll')) continue;
    const wrapper = document.createElement('div');
    wrapper.className = 'table-scroll';
    table.parentNode?.insertBefore(wrapper, table);
    wrapper.appendChild(table);
  }
}

function renderMarkdown(markdownText: string) {
  currentContent = markdownText;
  diagramSources = [];
  renderedSvgs = {};
  codeBlocks = [];

  const prepared = prepareFrontmatterLines(markdownText);
  activeLineOffset = prepared.lineOffset;
  const rawHtml = md.render(prepared.text);

  const cleanHtml = DOMPurify.sanitize(rawHtml, SANITIZE_CONFIG);
  rootEl.innerHTML = cleanHtml;
  transformCallouts(rootEl);
  wrapTables();
  setupDiagramObserver();

  postToApp({
    type: 'renderDone',
    noteId: currentNoteId,
    revision: currentRevision,
  });
}

async function handlePrepareExport() {
  try {
    const cards = Array.from(rootEl.querySelectorAll<HTMLElement>('.diagram-card'));
    for (const card of cards) {
      await renderDiagramCard(card, false);
    }

    const clone = rootEl.cloneNode(true) as HTMLElement;
    for (const btn of Array.from(clone.querySelectorAll('.code-copy-btn, .diagram-expand-btn'))) {
      btn.remove();
    }

    const html = clone.innerHTML;

    // Restore dark-themed diagrams if the user is viewing in dark/OLED mode
    if (currentTheme.isDark && cards.length > 0) {
      for (const card of cards) {
        delete card.dataset.renderedTheme;
      }
      setupDiagramObserver();
    }

    postToApp({
      type: 'exportHtml',
      noteId: currentNoteId,
      revision: currentRevision,
      html,
    });
  } catch (err) {
    postToApp({
      type: 'error',
      noteId: currentNoteId,
      revision: currentRevision,
      message: err instanceof Error ? err.message : 'Export preparation failed',
    });
  }
}

function scrollToSourceLine(targetLine: number) {
  const headings = Array.from(rootEl.querySelectorAll<HTMLElement>('[data-source-line]'));
  if (headings.length === 0) return;

  let best: HTMLElement = headings[0];
  for (const el of headings) {
    const line = Number.parseInt(el.getAttribute('data-source-line') ?? '0', 10);
    if (line <= targetLine) {
      best = el;
    } else {
      break;
    }
  }
  best.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

rootEl.addEventListener('click', (event) => {
  const target = event.target as HTMLElement | null;
  if (!target) return;

  const checkboxBtn = target.closest('.task-checkbox') as HTMLElement | null;
  if (checkboxBtn) {
    const lineAttr = checkboxBtn.getAttribute('data-line');
    const line = lineAttr ? Number.parseInt(lineAttr, 10) : NaN;
    const currentlyChecked = checkboxBtn.getAttribute('aria-checked') === 'true';
    const nextChecked = !currentlyChecked;
    checkboxBtn.setAttribute('aria-checked', nextChecked ? 'true' : 'false');
    checkboxBtn.classList.toggle('is-checked', nextChecked);
    if (Number.isFinite(line) && line > 0) {
      postToApp({
        type: 'toggleTask',
        noteId: currentNoteId,
        revision: currentRevision,
        line,
        checked: nextChecked,
      });
    }
    return;
  }

  const copyBtn = target.closest('.code-copy-btn') as HTMLElement | null;
  if (copyBtn) {
    const idx = Number.parseInt(copyBtn.getAttribute('data-code-index') ?? '-1', 10);
    const code = codeBlocks[idx];
    if (typeof code === 'string') {
      postToApp({
        type: 'copyCode',
        noteId: currentNoteId,
        revision: currentRevision,
        code,
      });
    }
    return;
  }

  const expandBtn = target.closest('.diagram-expand-btn') as HTMLElement | null;
  if (expandBtn) {
    const idx = Number.parseInt(expandBtn.getAttribute('data-expand-index') ?? '-1', 10);
    const entry = diagramSources[idx];
    if (entry) {
      postToApp({
        type: 'openDiagram',
        noteId: currentNoteId,
        revision: currentRevision,
        index: idx,
        kind: entry.kind,
        source: entry.source,
        svg: renderedSvgs[idx],
      });
    }
    return;
  }

  const img = target.closest('img') as HTMLImageElement | null;
  if (img && !img.closest('.diagram-card') && !img.closest('.katex')) {
    const src = img.getAttribute('src') ?? '';
    if (src) {
      event.preventDefault();
      postToApp({
        type: 'openImage',
        noteId: currentNoteId,
        revision: currentRevision,
        src,
        alt: img.getAttribute('alt') || 'Image',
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
      allowRemoteImages = Boolean(msg.allowRemoteImages);
      if (msg.theme) {
        applyTheme(msg.theme);
      }
      renderMarkdown(msg.content ?? '');
      break;
    }
    case 'setAllowRemoteImages': {
      const next = Boolean(msg.allowRemoteImages);
      if (next !== allowRemoteImages) {
        allowRemoteImages = next;
        if (currentContent) {
          renderMarkdown(currentContent);
        }
      }
      break;
    }
    case 'setTheme': {
      if (msg.theme) {
        const darkChanged = msg.theme.isDark !== currentTheme.isDark;
        applyTheme(msg.theme);
        if (darkChanged && currentContent) {
          const cards = Array.from(rootEl.querySelectorAll<HTMLElement>('.diagram-card'));
          for (const card of cards) {
            delete card.dataset.renderedTheme;
          }
          setupDiagramObserver();
        }
      }
      break;
    }
    case 'scrollToHeading': {
      if (typeof msg.line === 'number') {
        scrollToSourceLine(msg.line);
      }
      break;
    }
    case 'prepareExport': {
      void handlePrepareExport();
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
