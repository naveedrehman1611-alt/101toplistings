import type { PageEditorOptions } from '@/lib/page-editor-data';
import { insideOf } from '@/lib/page-tree';
import type { PasteAbout, Task } from '@/lib/page-paste';
import type { SeoIndex } from '@/lib/page-seo';
import type { Desk } from './desk';

/** The pages a pasted page may link to or stand in, by address. */
export function pasteAbout(
  self: { id: string; paths: string[] },
  options: PageEditorOptions,
  index: SeoIndex,
  known: boolean,
): PasteAbout {
  const targets: PasteAbout['targets'] = new Map();
  for (const g of options.linkChoices) {
    for (const p of g.pages) targets.set(p.href.toLowerCase(), { page_id: '', href: p.href });
  }
  for (const p of index.pages) {
    if (p.kind !== 'mine') targets.set(p.path.toLowerCase(), { page_id: '', href: p.path });
  }
  // Last, so that a page made here is known by its id: its address may change.
  for (const p of options.pages) {
    targets.delete(p.path.toLowerCase());
    if (!p.draft && !p.redirect_to) targets.set(p.path.toLowerCase(), { page_id: p.id, href: '' });
  }
  for (const path of self.paths) targets.delete(path.toLowerCase());

  const inside = new Set(insideOf(self.id, options.pages).map((p) => p.id));
  return {
    targets,
    parents: new Map<string, { parent_id: string; parent_path: string }>([
      ...options.site
        .filter((s) => s.holds)
        .map((s) => [s.path ?? s.route, { parent_id: '', parent_path: s.route }] as const),
      ...options.pages
        .filter((p) => p.id !== self.id && !inside.has(p.id))
        .map((p) => [p.path, { parent_id: p.id, parent_path: '' }] as const),
    ]),
    services: new Set(options.blocks.services.map((s) => s.slug)),
    known,
  };
}

/** The addresses offered to whoever writes the page: pages with words of their own. */
export const offered = (about: PasteAbout, index: SeoIndex) =>
  index.pages
    .filter((p) => p.counted && about.targets.has(p.path.toLowerCase()))
    .map((p) => p.path);

/** What the checks found, in words for whoever writes the page again. */
export const asksFor = (desk: Desk, task: Task): string[] => {
  const open = desk.checks.filter((c) => c.level !== 'ok');
  return (
    task === 'keyword'
      ? open.filter((c) => c.keyword || c.key.startsWith('clash-'))
      : [...open, ...desk.ai.filter((c) => !c.ok)]
  ).flatMap((c) => c.ask ?? []);
};
