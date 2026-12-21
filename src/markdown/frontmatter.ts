import YAML from 'yaml';

export interface ParsedFrontmatter {
  hasFrontmatter: boolean;
  valid: boolean;
  title: string | null;
  tags: string[];
  attributes: Record<string, unknown>;
  body: string;
  error?: string;
}

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

function normalizeTag(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') {
    return null;
  }
  const cleaned = String(raw).trim().replace(/^#+/, '').trim().toLowerCase();
  return cleaned.length > 0 ? cleaned : null;
}

function extractTagsFromValue(value: unknown): string[] {
  const seen = new Set<string>();
  const addTag = (item: unknown) => {
    const normalized = normalizeTag(item);
    if (normalized) {
      seen.add(normalized);
    }
  };

  if (Array.isArray(value)) {
    for (const entry of value) {
      addTag(entry);
    }
  } else if (typeof value === 'string') {
    for (const part of value.split(',')) {
      addTag(part);
    }
  }

  return Array.from(seen);
}

export function parseFrontmatter(content: string): ParsedFrontmatter {
  const match = content.match(FRONTMATTER_REGEX);
  if (!match) {
    return {
      hasFrontmatter: false,
      valid: true,
      title: null,
      tags: [],
      attributes: {},
      body: content,
    };
  }

  const rawYaml = match[1];
  const body = content.slice(match[0].length);

  try {
    const parsed: unknown = YAML.parse(rawYaml);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        hasFrontmatter: true,
        valid: true,
        title: null,
        tags: [],
        attributes: {},
        body,
      };
    }

    const attributes = parsed as Record<string, unknown>;
    const rawTitle = attributes.title;
    const title =
      typeof rawTitle === 'string' && rawTitle.trim().length > 0 ? rawTitle.trim() : null;
    const tags = extractTagsFromValue(attributes.tags ?? attributes.tag);

    return {
      hasFrontmatter: true,
      valid: true,
      title,
      tags,
      attributes,
      body,
    };
  } catch (err) {
    return {
      hasFrontmatter: true,
      valid: false,
      title: null,
      tags: [],
      attributes: {},
      body,
      error: err instanceof Error ? err.message : 'Invalid YAML frontmatter',
    };
  }
}
