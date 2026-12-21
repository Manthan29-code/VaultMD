export function normalizeTitleKey(title: string): string {
  return title.trim().toLowerCase();
}

export function stripFileExtension(fileName: string): string {
  return fileName.replace(/\.(md|markdown|txt)$/i, '').trim();
}

export function extractFrontmatterTitle(content: string): string | null {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    return null;
  }

  const lines = match[1].split(/\r?\n/);
  for (const line of lines) {
    const titleMatch = line.match(/^\s*title\s*:\s*(.+?)\s*$/);
    if (!titleMatch) {
      continue;
    }

    let raw = titleMatch[1].trim();
    if (
      (raw.startsWith('"') && raw.endsWith('"')) ||
      (raw.startsWith("'") && raw.endsWith("'"))
    ) {
      raw = raw.slice(1, -1).trim();
    }
    if (raw.length > 0) {
      return raw;
    }
  }
  return null;
}

export function extractFirstH1(content: string): string | null {
  const withoutFrontmatter = content.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '');
  const lines = withoutFrontmatter.split(/\r?\n/);
  let inFence = false;

  for (const line of lines) {
    if (/^\s*```|^\s*~~~/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      continue;
    }
    const h1 = line.match(/^\s*#\s+(.+?)\s*#*\s*$/);
    if (h1 && h1[1].trim().length > 0) {
      return h1[1].trim();
    }
  }
  return null;
}

export function extractTitleFromMarkdown(content: string, fallback = 'Untitled'): string {
  const fmTitle = extractFrontmatterTitle(content);
  if (fmTitle) {
    return fmTitle;
  }
  const h1Title = extractFirstH1(content);
  if (h1Title) {
    return h1Title;
  }
  const cleanedFallback = fallback.trim();
  return cleanedFallback.length > 0 ? cleanedFallback : 'Untitled';
}

export function ensureUniqueTitle(
  desiredTitle: string,
  isTitleKeyTaken: (titleKey: string) => boolean,
): { title: string; titleKey: string } {
  const base = desiredTitle.trim() || 'Untitled';
  const baseKey = normalizeTitleKey(base);
  if (!isTitleKeyTaken(baseKey)) {
    return { title: base, titleKey: baseKey };
  }

  let index = 2;
  while (index < 10_000) {
    const candidate = `${base} (${index})`;
    const key = normalizeTitleKey(candidate);
    if (!isTitleKeyTaken(key)) {
      return { title: candidate, titleKey: key };
    }
    index += 1;
  }

  const fallback = `${base} (${Date.now()})`;
  return { title: fallback, titleKey: normalizeTitleKey(fallback) };
}
