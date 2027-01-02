import type { PageData } from './custom-page';
import { flatten, type NavItem } from './nav-tree';
import type { PageListItem } from './page-tree';
import { sitePage } from './site-pages';
import type { SeoIndex } from './page-seo';
import { SITE_URL } from './site-url';

/**
 * Everything that leads to a page made in the admin: the header, the footer, its
 * card, the breadcrumbs of the pages inside it, and links in the text of other
 * pages. Pure: the Interlinks tab lists it, and the SEO check counts it.
 */

/** The pages above one of the website's pages, nearest first. */
export function aboveSite(route: string | null): string[] {
  const out: string[] = [];
  for (let at = route; at && out.length < 10; at = sitePage(at)?.parent ?? null) out.push(at);
  return out;
}

/** The pages above a page made here. */
export function aboveMine(
  page: Pick<PageData, 'parent_id' | 'parent_path'>,
  pages: { id: string; parent_id: string | null; parent_path: string | null }[],
): string[] {
  const out: string[] = [];
  let [id, route] = [page.parent_id, page.parent_path];
  while (id && out.length < 10) {
    out.push(id);
    const p = pages.find((x) => x.id === id);
    [id, route] = [p?.parent_id ?? '', p?.parent_path ?? ''];
  }
  return [...out, ...aboveSite(route || null)];
}

export type LeadsHere = { name: string; where: string; live: boolean };

export function leadsToPage(
  id: string,
  path: string,
  page: Pick<PageData, 'parent_id' | 'parent_path' | 'show_on_parent' | 'footer_place'>,
  around: {
    nav: NavItem[];
    /** Every page made here, with this one as it is on screen. */
    tree: PageListItem[];
    /** The interlinks of each, as they are saved. */
    linked: { id: string; title: string; draft: boolean; links: PageData['links'] }[];
    site: { route: string; name: string }[];
    footer: { id: string; heading: string }[];
    index: SeoIndex;
  },
): LeadsHere[] {
  const { nav, tree, linked, site, footer, index } = around;
  const parent = tree.find((p) => p.id === page.parent_id);
  const parentName = parent?.title ?? site.find((s) => s.route === page.parent_path)?.name;
  const column = footer.find((f) => f.id === page.footer_place)?.heading;
  const said = linked.flatMap((p) =>
    p.id === id
      ? []
      : p.links
          .filter((l) => l.page_id === id || l.href === path)
          .map((l) => ({
            id: p.id,
            name: p.title,
            where: `the words “${l.text}”`,
            live: !p.draft,
          })),
  );
  const told = new Set(said.map((l) => l.id));
  return [
    ...(flatten(nav).some((x) => x.item.page_id === id)
      ? [{ name: 'Header', where: 'the menu on every page', live: true }]
      : []),
    ...(column ? [{ name: 'Footer', where: column, live: true }] : []),
    ...(parentName && page.show_on_parent
      ? [{ name: parentName, where: 'its card for this page', live: !parent?.draft }]
      : []),
    ...tree
      .filter((p) => p.parent_id === id)
      .map((p) => ({ name: p.title, where: 'its breadcrumbs', live: !p.draft })),
    ...said.map(({ name, where, live }) => ({ name, where, live })),
    ...linksInTexts(id, index, told),
  ];
}

/** The pages with a link to this one written in their text. */
export function linksInTexts(
  id: string,
  index: SeoIndex,
  told: ReadonlySet<string> = new Set(),
): LeadsHere[] {
  const from = new Set(index.pages.find((p) => p.id === id)?.from);
  return index.pages
    .filter((p) => from.has(p.id) && !told.has(p.id))
    .map((p) => ({ name: p.name, where: 'a link in its text', live: p.counted }));
}

// The live address counts on a test copy of the website too: that is what people paste.
const hosts = [new URL(SITE_URL).host, 'rankyousite.com'].map((h) =>
  h.replace(/^www\./, '').replace(/[.]/g, '\\.'),
);
const OWN = new RegExp(`^https?://(?:www\\.)?(?:${hosts.join('|')})(?=[/?#]|$)`, 'i');
/** A whole address, https:// and all, of a page of this website. */
export const isOwnAddress = (href: string) => OWN.test(href);

/** The page an address leads to, written with or without the website's name. */
export function linksTo(
  address: string,
  targets: ReadonlyMap<string, { page_id: string; href: string }>,
): { page_id: string; href: string } | null {
  if (!address.trim()) return null;
  const path = address
    .trim()
    .replace(OWN, '')
    .split(/[?#]/)[0]
    .replace(/\.html?$/i, '')
    .replace(/\/+$/, '');
  const at = path.startsWith('/') ? path : path ? `/${path}` : '/';
  return targets.get(at.toLowerCase()) ?? null;
}
