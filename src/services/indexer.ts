import { parseFrontmatter } from '@/markdown/frontmatter';
import { normalizeTitleKey } from '@/markdown/title';
import { extractNoteReferences } from '@/markdown/wikilinks';
import {
  assetsRepo,
  linksRepo,
  notesRepo,
  tagsRepo,
  type NoteLinkInput,
} from '@/repositories';

export const indexerService = {
  indexNote(noteId: string, title: string, titleKey: string, content: string): void {
    const fm = parseFrontmatter(content);
    const refs = extractNoteReferences(content);

    const linkMap = new Map<string, NoteLinkInput>();

    for (const wiki of refs.wikilinks) {
      const target = notesRepo.getActiveByTitleKey(wiki.targetTitleKey);
      linkMap.set(wiki.targetTitle, {
        targetId: target?.id ?? null,
        targetTitle: target ? target.title : wiki.targetTitle,
      });
    }

    for (const targetId of refs.noteIds) {
      const target = notesRepo.getById(targetId);
      if (target && target.deletedAt === null) {
        linkMap.set(target.title, {
          targetId: target.id,
          targetTitle: target.title,
        });
      }
    }

    linksRepo.replaceNoteLinks(noteId, Array.from(linkMap.values()));
    linksRepo.connectUnresolvedLinks(noteId, normalizeTitleKey(titleKey), title);
    tagsRepo.replaceNoteTags(noteId, fm.tags);
    assetsRepo.replaceNoteAssets(noteId, refs.assetIds);
  },
};
