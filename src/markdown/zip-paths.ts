import { normalizeTitleKey } from './title';

export function validateSafeZipPath(rawPath: string): string | null {
  if (!rawPath || rawPath.includes('\0')) {
    return null;
  }
  const normalized = rawPath.replace(/\\/g, '/').trim();
  if (!normalized) {
    return null;
  }
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) {
    return null;
  }
  const segments = normalized.split('/');
  for (const seg of segments) {
    if (seg === '..') {
      return null;
    }
  }
  const cleaned = segments.filter((s) => s.length > 0 && s !== '.');
  if (cleaned.length === 0) {
    return null;
  }
  return cleaned.join('/');
}

export function sanitizeZipSegment(name: string, fallback = 'untitled'): string {
  const cleaned = name
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\.+$/g, '')
    .trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return fallback;
  }
  return cleaned.slice(0, 120);
}

export function deduplicateZipName(
  desiredStem: string,
  ext: string,
  usedKeysInDir: Set<string>,
): string {
  const safeStem = sanitizeZipSegment(desiredStem, 'untitled');
  const dotExt = ext.startsWith('.') ? ext : `.${ext}`;
  const baseName = `${safeStem}${dotExt}`;
  if (!usedKeysInDir.has(baseName.toLowerCase())) {
    usedKeysInDir.add(baseName.toLowerCase());
    return baseName;
  }

  let idx = 2;
  while (idx < 10_000) {
    const candidate = `${safeStem} (${idx})${dotExt}`;
    if (!usedKeysInDir.has(candidate.toLowerCase())) {
      usedKeysInDir.add(candidate.toLowerCase());
      return candidate;
    }
    idx += 1;
  }

  const fallback = `${safeStem} (${Date.now()})${dotExt}`;
  usedKeysInDir.add(fallback.toLowerCase());
  return fallback;
}

export function computeRelativePath(fromDirSegments: string[], toSegments: string[]): string {
  let common = 0;
  while (
    common < fromDirSegments.length &&
    common < toSegments.length - 1 &&
    fromDirSegments[common] === toSegments[common]
  ) {
    common += 1;
  }

  const ups = fromDirSegments.length - common;
  const parts: string[] = [];
  for (let i = 0; i < ups; i += 1) {
    parts.push('..');
  }
  for (let i = common; i < toSegments.length; i += 1) {
    parts.push(toSegments[i]);
  }
  return parts.join('/');
}

export function resolveRelativeZipPath(fromDirSegments: string[], relativeHref: string): string | null {
  const cleanHref = relativeHref.split('#')[0].split('?')[0].trim();
  if (!cleanHref || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleanHref)) {
    return null;
  }

  let decoded = cleanHref;
  try {
    decoded = decodeURIComponent(cleanHref);
  } catch {
    decoded = cleanHref;
  }

  const stack = [...fromDirSegments];
  for (const part of decoded.replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (stack.length === 0) return null;
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return stack.join('/');
}

function encodeMarkdownLinkPath(relPath: string): string {
  return relPath
    .split('/')
    .map((seg) => (seg === '..' || seg === '.' ? seg : encodeURIComponent(seg).replaceAll('%20', '%20')))
    .join('/');
}

function mapOutsideCode(
  content: string,
  transformText: (segment: string) => string,
): string {
  const lines = content.split(/(\r?\n)/);
  const out: string[] = [];
  let fenceChar: string | null = null;
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const part = lines[i];
    if (i % 2 === 1) {
      out.push(part);
      continue;
    }

    const fenceMatch = part.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (fenceChar === null) {
        fenceChar = marker[0];
        fenceLen = marker.length;
        out.push(part);
        continue;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && fenceMatch[2].trim() === '') {
        fenceChar = null;
        fenceLen = 0;
        out.push(part);
        continue;
      }
    }

    if (fenceChar !== null) {
      out.push(part);
      continue;
    }

    let cursor = 0;
    let lineResult = '';
    while (cursor < part.length) {
      const tickStart = part.indexOf('`', cursor);
      if (tickStart === -1) {
        lineResult += transformText(part.slice(cursor));
        break;
      }
      if (tickStart > cursor) {
        lineResult += transformText(part.slice(cursor, tickStart));
      }
      let tickEnd = tickStart;
      while (tickEnd < part.length && part[tickEnd] === '`') {
        tickEnd += 1;
      }
      const marker = part.slice(tickStart, tickEnd);
      const closing = part.indexOf(marker, tickEnd);
      if (closing === -1) {
        lineResult += marker;
        cursor = tickEnd;
      } else {
        lineResult += part.slice(tickStart, closing + marker.length);
        cursor = closing + marker.length;
      }
    }
    out.push(lineResult);
  }

  return out.join('');
}

export interface ZipExportRewriteContext {
  currentDirSegments: string[];
  noteIdToZipSegments: Map<string, string[]>;
  titleKeyToZipSegments: Map<string, string[]>;
  assetIdToZipSegments: Map<string, string[]>;
}

export function rewriteLinksForZipExport(
  content: string,
  ctx: ZipExportRewriteContext,
): string {
  return mapOutsideCode(content, (segment) => {
    let next = segment.replace(
      /\[\[([^[\]\r\n|]+?)(?:\|([^[\]\r\n]*?))?\]\]/g,
      (full, target: string, alias?: string) => {
        const dest = ctx.titleKeyToZipSegments.get(normalizeTitleKey(target));
        if (!dest) return full;
        const rel = encodeMarkdownLinkPath(computeRelativePath(ctx.currentDirSegments, dest));
        const label = (alias ?? target).trim();
        return `[${label}](${rel})`;
      },
    );

    next = next.replace(
      /\[([^\]]*)\]\(note:\/\/([a-zA-Z0-9_-]+)\)/g,
      (full, label: string, targetId: string) => {
        const dest = ctx.noteIdToZipSegments.get(targetId);
        if (!dest) return full;
        const rel = encodeMarkdownLinkPath(computeRelativePath(ctx.currentDirSegments, dest));
        return `[${label}](${rel})`;
      },
    );

    next = next.replace(
      /!\[([^\]]*)\]\(asset:\/\/([a-zA-Z0-9_-]+)\)/g,
      (full, alt: string, assetId: string) => {
        const dest = ctx.assetIdToZipSegments.get(assetId);
        if (!dest) return full;
        const rel = encodeMarkdownLinkPath(computeRelativePath(ctx.currentDirSegments, dest));
        return `![${alt}](${rel})`;
      },
    );

    return next;
  });
}

export interface ZipImportRewriteContext {
  currentDirSegments: string[];
  zipPathToNoteTitle: Map<string, string>;
  zipPathToAssetId: Map<string, string>;
}

export function rewriteLinksForZipImport(
  content: string,
  ctx: ZipImportRewriteContext,
): string {
  return mapOutsideCode(content, (segment) => {
    let next = segment.replace(
      /!\[([^\]]*)\]\(([^)]+)\)/g,
      (full, alt: string, href: string) => {
        const resolved = resolveRelativeZipPath(ctx.currentDirSegments, href);
        if (!resolved) return full;
        const assetId = ctx.zipPathToAssetId.get(resolved);
        if (!assetId) return full;
        return `![${alt}](asset://${assetId})`;
      },
    );

    next = next.replace(
      /(?<!!)\[([^\]]+)\]\(([^)]+)\)/g,
      (full, label: string, href: string) => {
        const resolved = resolveRelativeZipPath(ctx.currentDirSegments, href);
        if (!resolved) return full;
        const title = ctx.zipPathToNoteTitle.get(resolved);
        if (!title) return full;
        return label.trim() === title ? `[[${title}]]` : `[[${title}|${label}]]`;
      },
    );

    return next;
  });
}
