import { parseFrontmatter } from './frontmatter';
import { extractNoteReferences } from './wikilinks';

export interface OutlineHeading {
  level: 1 | 2 | 3;
  text: string;
  line: number; // 1-based line number in original .md file
}

export interface NoteStats {
  words: number;
  characters: number;
  charactersWithoutSpaces: number;
  headings: number;
  linkedNotes: number;
  readingTimeMinutes: number;
}

const FRONTMATTER_BLOCK_REGEX = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/;

function stripHeadingFormatting(raw: string): string {
  return raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[\[([^[\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/[`*_~]/g, '')
    .trim();
}

export function extractHeadings(content: string): OutlineHeading[] {
  const fmMatch = content.match(FRONTMATTER_BLOCK_REGEX);
  const startLineOffset = fmMatch ? fmMatch[0].split(/\r?\n/).length - 1 : 0;
  const body = fmMatch ? content.slice(fmMatch[0].length) : content;

  const lines = body.split(/\r?\n/);
  const headings: OutlineHeading[] = [];
  let fenceChar: string | null = null;
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (fenceChar === null) {
        fenceChar = marker[0];
        fenceLen = marker.length;
        continue;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && fenceMatch[2].trim() === '') {
        fenceChar = null;
        fenceLen = 0;
        continue;
      }
    }

    if (fenceChar !== null) {
      continue;
    }

    const headingMatch = line.match(/^\s{0,3}(#{1,3})\s+(.+?)\s*#*\s*$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      const text = stripHeadingFormatting(headingMatch[2]);
      if (text) {
        headings.push({
          level,
          text,
          line: startLineOffset + i + 1,
        });
      }
    }
  }

  return headings;
}

export function markdownToPlainText(content: string): string {
  const { body } = parseFrontmatter(content);
  const lines = body.split(/\r?\n/);
  const out: string[] = [];
  let fenceChar: string | null = null;
  let fenceLen = 0;

  for (const line of lines) {
    const fenceMatch = line.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (fenceChar === null) {
        fenceChar = marker[0];
        fenceLen = marker.length;
        continue;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && fenceMatch[2].trim() === '') {
        fenceChar = null;
        fenceLen = 0;
        continue;
      }
    }

    if (fenceChar !== null) {
      out.push(line);
      continue;
    }

    if (/^\s{0,3}([-*_])\s*(\1\s*){2,}$/.test(line)) {
      continue;
    }

    let cleaned = line
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/^\s{0,3}>\s?(?:\[![A-Z]+\]\s*)?/, '')
      .replace(/^\s*([-*+]|\d+[.)])\s+\[[ xX]\]\s+/, '')
      .replace(/^\s*([-*+]|\d+[.)])\s+/, '')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\[\[([^[\]|]+)\|([^\]]+)\]\]/g, '$2')
      .replace(/\[\[([^\]]+)\]\]/g, '$1')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/(\*\*|__)(.*?)\1/g, '$2')
      .replace(/(\*|_)(.*?)\1/g, '$2')
      .replace(/~~(.*?)~~/g, '$1');

    cleaned = cleaned.replace(/<\/?(?:details|summary)>/gi, '');
    out.push(cleaned);
  }

  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function computeNoteStats(
  content: string,
  backlinksCount = 0,
): NoteStats {
  const plain = markdownToPlainText(content);
  const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  const characters = content.length;
  const charactersWithoutSpaces = content.replace(/\s/g, '').length;
  const headings = extractHeadings(content).length;
  const refs = extractNoteReferences(content);
  const linkedNotes = refs.wikilinks.length + refs.noteIds.length + backlinksCount;
  const readingTimeMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));

  return {
    words,
    characters,
    charactersWithoutSpaces,
    headings,
    linkedNotes,
    readingTimeMinutes,
  };
}
