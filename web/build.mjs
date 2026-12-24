import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const generatedDir = resolve(rootDir, 'src/generated');

const CSP_META =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-__CSP_NONCE__' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none';">`;

const PREVIEW_CSP_META =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-__CSP_NONCE__' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data: https: http:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none';">`;

const EDITOR_CSS = `
  :root {
    --bg: #ffffff;
    --surface: #f5f5f5;
    --text: #191c20;
    --muted: #44474e;
    --primary: #415e91;
    --primary-container: #d7e2ff;
    --outline: #c4c6d0;
  }
  * { box-sizing: border-box; }
  html, body, #editor {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    background: var(--bg);
    color: var(--text);
  }
`;

const PREVIEW_BASE_CSS = `
  :root {
    --bg: #ffffff;
    --surface: #f5f5f5;
    --surface-variant: #e0e2ec;
    --text: #191c20;
    --muted: #44474e;
    --primary: #415e91;
    --on-primary: #ffffff;
    --primary-container: #d7e2ff;
    --outline: #c4c6d0;
    --error: #ba1a1a;
    --error-container: #ffdad6;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: var(--bg);
    color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    font-size: 16px;
    line-height: 1.65;
    -webkit-text-size-adjust: 100%;
  }
  #content {
    padding: 16px 18px 64px 18px;
    word-wrap: break-word;
  }
  h1, h2, h3, h4, h5, h6 {
    margin: 1.25em 0 0.5em;
    line-height: 1.3;
    font-weight: 700;
  }
  h1:first-child, h2:first-child, p:first-child { margin-top: 0; }
  h1 { font-size: 1.75em; border-bottom: 1px solid var(--outline); padding-bottom: 0.25em; }
  h2 { font-size: 1.4em; border-bottom: 1px solid var(--outline); padding-bottom: 0.2em; }
  h3 { font-size: 1.2em; }
  a { color: var(--primary); text-decoration: underline; }
  blockquote {
    margin: 1em 0;
    padding: 0.5em 1em;
    border-left: 4px solid var(--primary);
    background: var(--surface);
    color: var(--muted);
    border-radius: 0 8px 8px 0;
  }
  .callout {
    margin: 1em 0;
    padding: 10px 14px;
    border-left: 4px solid var(--primary);
    background: var(--surface);
    border-radius: 0 10px 10px 0;
  }
  .callout-title {
    font-weight: 700;
    font-size: 0.85em;
    letter-spacing: 0.04em;
    margin-bottom: 4px;
    color: var(--primary);
  }
  .callout-tip { border-left-color: #0f766e; }
  .callout-tip .callout-title { color: #0f766e; }
  .callout-important { border-left-color: #7c3aed; }
  .callout-important .callout-title { color: #7c3aed; }
  .callout-warning { border-left-color: #d97706; }
  .callout-warning .callout-title { color: #d97706; }
  .callout-caution { border-left-color: var(--error); }
  .callout-caution .callout-title { color: var(--error); }
  details {
    margin: 1em 0;
    padding: 8px 12px;
    border: 1px solid var(--outline);
    border-radius: 10px;
    background: var(--surface);
  }
  summary {
    cursor: pointer;
    font-weight: 600;
  }
  code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.88em;
    background: var(--surface);
    padding: 0.15em 0.35em;
    border-radius: 4px;
  }
  .code-card, .diagram-card {
    margin: 1em 0;
    border: 1px solid var(--outline);
    border-radius: 10px;
    overflow: hidden;
    background: var(--surface);
  }
  .code-header, .diagram-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 12px;
    border-bottom: 1px solid var(--outline);
    font-size: 0.78em;
    font-weight: 600;
    color: var(--muted);
  }
  .code-copy-btn, .diagram-expand-btn {
    border: 1px solid var(--outline);
    background: transparent;
    color: var(--primary);
    border-radius: 6px;
    padding: 3px 10px;
    font-size: 0.95em;
    font-weight: 600;
    cursor: pointer;
  }
  .code-card pre {
    margin: 0;
    padding: 12px 14px;
    overflow-x: auto;
    border: 0;
    border-radius: 0;
    background: transparent;
  }
  .code-card pre code {
    background: transparent;
    padding: 0;
    white-space: pre;
    display: block;
  }
  .diagram-body {
    padding: 12px;
    overflow-x: auto;
    display: flex;
    justify-content: center;
  }
  .diagram-body svg {
    max-width: 100%;
    height: auto;
  }
  .diagram-loading {
    color: var(--muted);
    font-size: 0.9em;
    padding: 12px;
  }
  .diagram-error {
    color: var(--error);
    background: var(--error-container);
    padding: 10px 12px;
    border-radius: 8px;
    font-size: 0.9em;
    width: 100%;
  }
  hr {
    border: 0;
    border-top: 1px solid var(--outline);
    margin: 1.5em 0;
  }
  .table-scroll {
    width: 100%;
    overflow-x: auto;
    margin: 1em 0;
  }
  table {
    border-collapse: collapse;
    min-width: 100%;
  }
  th, td {
    border: 1px solid var(--outline);
    padding: 8px 12px;
    text-align: left;
  }
  th {
    background: var(--surface);
    font-weight: 600;
  }
  ul, ol {
    padding-left: 1.5em;
  }
  li + li { margin-top: 0.25em; }
  li.task-list-item {
    list-style: none;
    margin-left: -1.35em;
  }
  .task-checkbox {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    position: relative;
    width: 18px;
    height: 18px;
    vertical-align: -3px;
    margin-right: 8px;
    padding: 0;
    border-radius: 4px;
    border: 2px solid var(--muted);
    background: transparent;
    cursor: pointer;
    flex-shrink: 0;
  }
  .task-checkbox.is-checked {
    background: var(--primary);
    border-color: var(--primary);
  }
  .task-checkbox.is-checked::after {
    content: "";
    width: 5px;
    height: 9px;
    border: solid var(--surface);
    border-width: 0 2px 2px 0;
    transform: rotate(45deg);
    margin-bottom: 2px;
  }
  a.wikilink {
    color: var(--primary);
    text-decoration: none;
    background: var(--primary-container);
    padding: 1px 6px;
    border-radius: 6px;
  }
  img {
    max-width: 100%;
    height: auto;
    border-radius: 10px;
    display: block;
    margin: 0.75em 0;
  }
  .remote-img-placeholder {
    display: inline-block;
    padding: 8px 12px;
    border: 1px dashed var(--outline);
    border-radius: 8px;
    color: var(--muted);
    background: var(--surface);
    font-size: 0.9em;
  }
  .footnotes {
    margin-top: 2em;
    font-size: 0.9em;
    color: var(--muted);
  }
  /* highlight.js light & dark tokens */
  .hljs-comment, .hljs-quote { color: #6a737d; font-style: italic; }
  .hljs-keyword, .hljs-selector-tag, .hljs-subst { color: #d73a49; font-weight: 600; }
  .hljs-number, .hljs-literal, .hljs-variable, .hljs-template-variable { color: #005cc5; }
  .hljs-string, .hljs-doctag { color: #032f62; }
  .hljs-title, .hljs-section, .hljs-selector-id { color: #6f42c1; font-weight: 600; }
  .hljs-type, .hljs-class .hljs-title { color: #e36209; }
  .hljs-built_in, .hljs-attr, .hljs-name { color: #22863a; }
  html.dark .hljs-comment, html.dark .hljs-quote { color: #8b949e; }
  html.dark .hljs-keyword, html.dark .hljs-selector-tag, html.dark .hljs-subst { color: #ff7b72; }
  html.dark .hljs-number, html.dark .hljs-literal, html.dark .hljs-variable { color: #79c0ff; }
  html.dark .hljs-string, html.dark .hljs-doctag { color: #a5d6ff; }
  html.dark .hljs-title, html.dark .hljs-section, html.dark .hljs-selector-id { color: #d2a8ff; }
  html.dark .hljs-type, html.dark .hljs-class .hljs-title { color: #ffa657; }
  html.dark .hljs-built_in, html.dark .hljs-attr, html.dark .hljs-name { color: #7ee787; }
`;

const DIAGRAM_CSS = `
  :root {
    --bg: #ffffff;
    --surface: #f5f5f5;
    --text: #191c20;
    --primary: #415e91;
    --outline: #c4c6d0;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: var(--bg);
    color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  #viewport {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    touch-action: none;
    overflow: hidden;
  }
  #stage {
    transform-origin: center center;
    padding: 20px;
  }
  .controls {
    position: fixed;
    right: 14px;
    bottom: 18px;
    display: flex;
    align-items: center;
    gap: 6px;
    background: var(--surface);
    border: 1px solid var(--outline);
    border-radius: 9999px;
    padding: 4px 10px;
  }
  .controls button {
    border: 0;
    background: transparent;
    color: var(--primary);
    font-size: 16px;
    font-weight: 700;
    padding: 4px 8px;
    cursor: pointer;
  }
  #zoom-badge {
    font-size: 12px;
    min-width: 40px;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
`;

async function buildOfflineKatexCss() {
  try {
    const katexCssPath = resolve(rootDir, 'node_modules/katex/dist/katex.min.css');
    const fontsDir = resolve(rootDir, 'node_modules/katex/dist/fonts');
    let katexCss = await readFile(katexCssPath, 'utf8');

    // Keep only woff2 font faces and inline them as data: URIs for CSP font-src data:
    katexCss = katexCss.replace(
      /src:url\(fonts\/([^)]+\.woff2)\) format\("woff2"\)(?:,url\([^)]+\) format\("[^"]+"\))*/g,
      'src:url(fonts/$1) format("woff2")',
    );

    const fontMatches = Array.from(katexCss.matchAll(/url\(fonts\/([^)]+\.woff2)\)/g));
    const cache = new Map();
    for (const match of fontMatches) {
      const fileName = match[1];
      if (!cache.has(fileName)) {
        const fontBytes = await readFile(resolve(fontsDir, fileName));
        cache.set(fileName, `data:font/woff2;base64,${fontBytes.toString('base64')}`);
      }
      katexCss = katexCss.replaceAll(`url(fonts/${fileName})`, `url(${cache.get(fileName)})`);
    }

    let texmathCss = '';
    try {
      texmathCss = await readFile(
        resolve(rootDir, 'node_modules/markdown-it-texmath/css/texmath.min.css'),
        'utf8',
      );
    } catch {
      texmathCss = '';
    }

    return `${katexCss}\n${texmathCss}`;
  } catch {
    return '';
  }
}

function escapeClosingScript(js) {
  return js.replace(/<\/script>/gi, '<\\/script>');
}

async function bundleEntry(entryFile) {
  const result = await esbuild.build({
    entryPoints: [entryFile],
    bundle: true,
    minify: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: ['es2020'],
  });
  return result.outputFiles[0].text;
}

function buildHtml(title, css, rootMarkup, js, cspMeta = CSP_META) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
${cspMeta}
<title>${title}</title>
<style>${css}</style>
</head>
<body>
${rootMarkup}
<script nonce="__CSP_NONCE__">${escapeClosingScript(js)}</script>
</body>
</html>`;
}

async function writeGeneratedModule(outFile, exportsMap) {
  const lines = ['// Auto-generated by web/build.mjs. Do not edit by hand.'];
  for (const [name, value] of Object.entries(exportsMap)) {
    lines.push(`export const ${name} = ${JSON.stringify(value)};`);
  }
  await writeFile(outFile, `${lines.join('\n')}\n`, 'utf8');
}

async function main() {
  await mkdir(generatedDir, { recursive: true });

  const [editorJs, previewJs, diagramJs, katexCss] = await Promise.all([
    bundleEntry(resolve(__dirname, 'editor/main.ts')),
    bundleEntry(resolve(__dirname, 'preview/main.ts')),
    bundleEntry(resolve(__dirname, 'diagram/main.ts')),
    buildOfflineKatexCss(),
  ]);

  const previewCss = `${PREVIEW_BASE_CSS}\n${katexCss}`;
  const editorHtml = buildHtml('VaultMD Editor', EDITOR_CSS, '<div id="editor"></div>', editorJs);
  const previewHtml = buildHtml('VaultMD Preview', previewCss, '<main id="content"></main>', previewJs, PREVIEW_CSP_META);
  const diagramHtml = buildHtml(
    'VaultMD Diagram',
    DIAGRAM_CSS,
    `<div id="viewport"><div id="stage"></div></div>
     <div class="controls">
       <button type="button" id="zoom-out">-</button>
       <span id="zoom-badge">100%</span>
       <button type="button" id="zoom-in">+</button>
       <button type="button" id="zoom-reset">Fit</button>
     </div>`,
    diagramJs,
  );

  await Promise.all([
    writeGeneratedModule(resolve(generatedDir, 'editor-html.ts'), { EDITOR_HTML: editorHtml }),
    writeGeneratedModule(resolve(generatedDir, 'preview-html.ts'), {
      PREVIEW_HTML: previewHtml,
      PREVIEW_PRINT_CSS: previewCss,
    }),
    writeGeneratedModule(resolve(generatedDir, 'diagram-html.ts'), { DIAGRAM_HTML: diagramHtml }),
  ]);

  console.log('Built WebView bundles into src/generated/');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
