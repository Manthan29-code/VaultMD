import { instance as vizInstance } from '@viz-js/viz';
import DOMPurify from 'dompurify';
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
  type: 'loadDiagram' | 'setTheme' | 'exportDiagram';
  noteId: string;
  revision: number;
  kind?: 'mermaid' | 'graphviz' | 'svg';
  source?: string;
  svg?: string;
  theme?: WebViewTheme;
  format?: 'png' | 'svg';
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

let scale = 1;
let tx = 0;
let ty = 0;

const MIN_SCALE = 0.5;
const MAX_SCALE = 5;

const viewportEl = document.getElementById('viewport') as HTMLElement;
const stageEl = document.getElementById('stage') as HTMLElement;
const zoomBadgeEl = document.getElementById('zoom-badge') as HTMLElement;

function postToApp(payload: Record<string, unknown>) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(payload));
}

function applyTheme(theme: WebViewTheme) {
  currentTheme = theme;
  const root = document.documentElement;
  root.style.setProperty('--bg', theme.background);
  root.style.setProperty('--surface', theme.surface);
  root.style.setProperty('--text', theme.text);
  root.style.setProperty('--primary', theme.primary);
  root.style.setProperty('--outline', theme.outlineVariant);
  document.body.style.backgroundColor = theme.background;
  document.body.style.color = theme.text;
}

function applyTransform() {
  stageEl.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
  zoomBadgeEl.textContent = `${Math.round(scale * 100)}%`;
}

function resetTransform() {
  scale = 1;
  tx = 0;
  ty = 0;
  applyTransform();
}

function clampScale(next: number): number {
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, next));
}

function sanitizeSvg(rawSvg: string): string {
  return DOMPurify.sanitize(rawSvg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'foreignObject', 'animate', 'set'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
  });
}

function fitSvgToViewport() {
  const svgNode = stageEl.querySelector('svg');
  if (!svgNode) return;

  const vb = svgNode.viewBox?.baseVal;
  const attrW = Number.parseFloat(svgNode.getAttribute('width') ?? '');
  const attrH = Number.parseFloat(svgNode.getAttribute('height') ?? '');
  const natW = vb && vb.width > 0 ? vb.width : Number.isFinite(attrW) && attrW > 0 ? attrW : 600;
  const natH = vb && vb.height > 0 ? vb.height : Number.isFinite(attrH) && attrH > 0 ? attrH : 400;

  const maxW = Math.max(240, window.innerWidth * 0.92);
  const maxH = Math.max(200, window.innerHeight * 0.78);
  const fit = Math.min(maxW / natW, maxH / natH);

  svgNode.style.width = `${Math.max(120, Math.round(natW * fit))}px`;
  svgNode.style.height = `${Math.max(80, Math.round(natH * fit))}px`;
  svgNode.style.maxWidth = 'none';
  svgNode.style.maxHeight = 'none';
}

async function renderDiagram(msg: IncomingMessage) {
  const kind = msg.kind ?? 'mermaid';
  const source = msg.source ?? '';
  let cleanSvg = '';

  try {
    if (msg.svg && !msg.theme) {
      cleanSvg = sanitizeSvg(msg.svg);
    } else if (kind === 'mermaid') {
      mermaidInitialize({
        startOnLoad: false,
        securityLevel: 'strict',
        htmlLabels: false,
        flowchart: { htmlLabels: false },
        theme: currentTheme.isDark ? 'dark' : 'default',
      } as Parameters<typeof mermaidInitialize>[0]);
      const { svg } = await mermaidRender(`diagram-viewer-${Date.now()}`, source);
      cleanSvg = sanitizeSvg(svg);
    } else if (kind === 'graphviz') {
      const viz = await vizInstance();
      const svgEl = viz.renderSVGElement(source);
      cleanSvg = sanitizeSvg(svgEl.outerHTML);
    } else {
      cleanSvg = sanitizeSvg(source);
    }

    if (!cleanSvg.trim()) {
      throw new Error('Empty or invalid SVG output');
    }

    stageEl.innerHTML = cleanSvg;
    fitSvgToViewport();
    resetTransform();
    window.addEventListener('resize', () => {
  fitSvgToViewport();
});

postToApp({
      type: 'renderDone',
      noteId: currentNoteId,
      revision: currentRevision,
    });
  } catch (err) {
    const errText = err instanceof Error ? err.message : 'Failed to render diagram';
    stageEl.textContent = errText;
    window.addEventListener('resize', () => {
  fitSvgToViewport();
});

postToApp({
      type: 'error',
      noteId: currentNoteId,
      revision: currentRevision,
      message: errText,
    });
  }
}

function buildNormalizedSvgForExport(): { svgString: string; width: number; height: number } {
  const svgEl = stageEl.querySelector('svg');
  if (!svgEl) {
    throw new Error('No rendered SVG available to export');
  }
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

  const rect = svgEl.getBoundingClientRect();
  const vb = svgEl.viewBox?.baseVal;
  const width = Math.max(1, Math.round(vb && vb.width > 0 ? vb.width : rect.width || 800));
  const height = Math.max(1, Math.round(vb && vb.height > 0 ? vb.height : rect.height || 600));

  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.style.maxWidth = '';
  clone.style.maxHeight = '';

  return {
    svgString: new XMLSerializer().serializeToString(clone),
    width,
    height,
  };
}

function svgStringToBase64(svg: string): string {
  const bytes = new TextEncoder().encode(svg);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function handleExport(format: 'png' | 'svg') {
  try {
    const { svgString, width, height } = buildNormalizedSvgForExport();
    if (format === 'svg') {
      window.addEventListener('resize', () => {
  fitSvgToViewport();
});

postToApp({
        type: 'diagramExportData',
        noteId: currentNoteId,
        revision: currentRevision,
        format: 'svg',
        data: svgString,
      });
      return;
    }

    const img = new Image();
    const dataUrl = `data:image/svg+xml;base64,${svgStringToBase64(svgString)}`;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to rasterize SVG into PNG'));
      img.src = dataUrl;
    });

    const dpr = 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(4096, width * dpr);
    canvas.height = Math.min(4096, height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable');
    }

    ctx.fillStyle = currentTheme.background || '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const pngDataUrl = canvas.toDataURL('image/png');
    window.addEventListener('resize', () => {
  fitSvgToViewport();
});

postToApp({
      type: 'diagramExportData',
      noteId: currentNoteId,
      revision: currentRevision,
      format: 'png',
      data: pngDataUrl,
    });
  } catch (err) {
    window.addEventListener('resize', () => {
  fitSvgToViewport();
});

postToApp({
      type: 'error',
      noteId: currentNoteId,
      revision: currentRevision,
      message: err instanceof Error ? err.message : 'Diagram export failed',
    });
  }
}

// Touch pan, pinch-zoom (up to 5x), and double-tap reset
let gestureMode: 'none' | 'pan' | 'pinch' = 'none';
let startX = 0;
let startY = 0;
let startTx = 0;
let startTy = 0;
let startDist = 0;
let startScale = 1;
let lastTapTime = 0;

function distance(t1: Touch, t2: Touch): number {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

viewportEl.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapTime < 280) {
        resetTransform();
        lastTapTime = 0;
        gestureMode = 'none';
        return;
      }
      lastTapTime = now;
      gestureMode = 'pan';
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTx = tx;
      startTy = ty;
    } else if (e.touches.length === 2) {
      gestureMode = 'pinch';
      startDist = distance(e.touches[0], e.touches[1]);
      startScale = scale;
      startTx = tx;
      startTy = ty;
    }
  },
  { passive: true },
);

viewportEl.addEventListener(
  'touchmove',
  (e) => {
    if (gestureMode === 'pan' && e.touches.length === 1) {
      tx = startTx + (e.touches[0].clientX - startX);
      ty = startTy + (e.touches[0].clientY - startY);
      applyTransform();
    } else if (gestureMode === 'pinch' && e.touches.length === 2 && startDist > 0) {
      const nextDist = distance(e.touches[0], e.touches[1]);
      scale = clampScale(startScale * (nextDist / startDist));
      applyTransform();
    }
  },
  { passive: true },
);

viewportEl.addEventListener('touchend', (e) => {
  if (e.touches.length === 0) {
    gestureMode = 'none';
  }
});

document.getElementById('zoom-in')?.addEventListener('click', () => {
  scale = clampScale(scale * 1.25);
  applyTransform();
});
document.getElementById('zoom-out')?.addEventListener('click', () => {
  scale = clampScale(scale / 1.25);
  applyTransform();
});
document.getElementById('zoom-reset')?.addEventListener('click', () => {
  resetTransform();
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
    case 'loadDiagram': {
      currentNoteId = msg.noteId;
      currentRevision = msg.revision;
      if (msg.theme) applyTheme(msg.theme);
      void renderDiagram(msg);
      break;
    }
    case 'setTheme': {
      if (msg.theme) {
        applyTheme(msg.theme);
      }
      break;
    }
    case 'exportDiagram': {
      if (msg.format) {
        void handleExport(msg.format);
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

window.addEventListener('resize', () => {
  fitSvgToViewport();
});

postToApp({
  type: 'ready',
  noteId: currentNoteId,
  revision: currentRevision,
});
