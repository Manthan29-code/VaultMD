import { normalizeTitleKey } from './title';

export interface ParsedNoteLinks {
  wikilinks: { targetTitle: string; targetTitleKey: string }[];
  noteIds: string[];
  assetIds: string[];
}

const WIKILINK_REGEX = /\[\[([^[\]\r\n|]+?)(?:\|([^[\]\r\n]*?))?\]\]/g;
const NOTE_URI_REGEX = /\[[^\]]*\]\(note:\/\/([a-zA-Z0-9_-]+)\)/g;
const ASSET_URI_REGEX = /asset:\/\/([a-zA-Z0-9_-]+)/g;

/**
 * Transforms or inspects prose segments outside fenced code blocks and inline code spans.
 */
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
    // Preserve newline tokens untouched
    if (i % 2 === 1) {
      out.push(part);
      continue;
    }

    const fenceMatch = part.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      const char = marker[0];
      if (fenceChar === null) {
        fenceChar = char;
        fenceLen = marker.length;
        out.push(part);
        continue;
      } else if (char === fenceChar && marker.length >= fenceLen && fenceMatch[2].trim() === '') {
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

    // Split line by inline backtick spans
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
      const spanMarker = part.slice(tickStart, tickEnd);
      const closing = part.indexOf(spanMarker, tickEnd);
      if (closing === -1) {
        // Unclosed backtick: treat remainder as prose
        lineResult += spanMarker;
        cursor = tickEnd;
      } else {
        lineResult += part.slice(tickStart, closing + spanMarker.length);
        cursor = closing + spanMarker.length;
      }
    }

    out.push(lineResult);
  }

  return out.join('');
}

export function extractNoteReferences(content: string): ParsedNoteLinks {
  const wikiMap = new Map<string, string>();
  const noteIdSet = new Set<string>();
  const assetIdSet = new Set<string>();

  mapOutsideCode(content, (segment) => {
    WIKILINK_REGEX.lastIndex = 0;
    let wikiMatch: RegExpExecArray | null;
    while ((wikiMatch = WIKILINK_REGEX.exec(segment)) !== null) {
      const rawTarget = wikiMatch[1].trim();
      const key = normalizeTitleKey(rawTarget);
      if (key && !wikiMap.has(key)) {
        wikiMap.set(key, rawTarget);
      }
    }

    NOTE_URI_REGEX.lastIndex = 0;
    let noteMatch: RegExpExecArray | null;
    while ((noteMatch = NOTE_URI_REGEX.exec(segment)) !== null) {
      if (noteMatch[1]) {
        noteIdSet.add(noteMatch[1]);
      }
    }

    ASSET_URI_REGEX.lastIndex = 0;
    let assetMatch: RegExpExecArray | null;
    while ((assetMatch = ASSET_URI_REGEX.exec(segment)) !== null) {
      if (assetMatch[1]) {
        assetIdSet.add(assetMatch[1]);
      }
    }

    return segment;
  });

  return {
    wikilinks: Array.from(wikiMap.entries()).map(([targetTitleKey, targetTitle]) => ({
      targetTitle,
      targetTitleKey,
    })),
    noteIds: Array.from(noteIdSet),
    assetIds: Array.from(assetIdSet),
  };
}

export function rewriteWikilinks(
  content: string,
  oldTitle: string,
  newTitle: string,
): { content: string; changed: boolean } {
  const oldKey = normalizeTitleKey(oldTitle);
  if (!oldKey || oldKey === normalizeTitleKey(newTitle) && oldTitle === newTitle) {
    return { content, changed: false };
  }

  let changed = false;
  const nextContent = mapOutsideCode(content, (segment) =>
    segment.replace(WIKILINK_REGEX, (full, target: string, alias?: string) => {
      if (normalizeTitleKey(target) !== oldKey) {
        return full;
      }
      changed = true;
      if (alias !== undefined) {
        return `[[${newTitle}|${alias}]]`;
      }
      return `[[${newTitle}]]`;
    }),
  );

  return { content: nextContent, changed };
}

export function toggleChecklistLine(
  content: string,
  lineNumber1Based: number,
  checked: boolean,
): string | null {
  if (lineNumber1Based < 1) {
    return null;
  }

  const parts = content.split(/(\r?\n)/);
  const lineIdx = (lineNumber1Based - 1) * 2;
  if (lineIdx >= parts.length) {
    return null;
  }

  const line = parts[lineIdx];
  const taskMatch = line.match(/^(\s*(?:[-*+]|\d+[.)])\s+\[)[ xX](\].*)$/);
  if (!taskMatch) {
    return null;
  }

  const nextMark = checked ? 'x' : ' ';
  parts[lineIdx] = `${taskMatch[1]}${nextMark}${taskMatch[2]}`;
  return parts.join('');
}
