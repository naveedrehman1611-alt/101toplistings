import type { PageCard } from '@/components/blog/blocks';
import type { Hero, HeroPicture } from '@/components/hero-image';
import type { PageData, PageHeroSettings, PageImage } from './custom-page';
import { mediaUrl } from './media';
import { NO_MOVES, moved, type Moves } from './moves';
import type { NavPage } from './nav-tree';

/**
 * How the pages made in Admin → Pages stand to each other: which is inside
 * which, their addresses, cards and breadcrumbs. Pure, so the live page, the
 * full preview and the editor work them out in one way.
 */

/** A published page as lists, menus and other pages need it. */
export type PageListItem = NavPage & {
  show_on_parent: boolean;
  footer_place: string | null;
  noindex: boolean;
  redirect_to: string | null;
  seo_description: string | null;
  short_answer: { answer?: string } | null;
  design: { menu?: boolean; footer?: boolean } | null;
  updated_at: string;
  status: 'draft' | 'published';
};

export const toListItem = (row: Record<string, unknown>): PageListItem =>
  ({ ...row, draft: row.status !== 'published' }) as PageListItem;

/** The cards of the pages inside a page, for the page itself. */
export function cardsInside(
  parent: { id?: string; route?: string },
  pages: PageListItem[],
  paths: (p: PageListItem) => string = (p) => p.path,
): PageCard[] {
  return pages
    .filter(
      (p) =>
        p.show_on_parent &&
        !p.redirect_to &&
        (parent.id ? p.parent_id === parent.id : p.parent_path === parent.route),
    )
    .map((p) => ({
      path: paths(p),
      title: p.title,
      text: p.seo_description || p.short_answer?.answer || '',
      ...(p.draft ? { draft: true } : {}),
    }));
}

/** A page of the site itself, as far as breadcrumbs and addresses need it. */
export type SitePlace = {
  route: string;
  name: string;
  parent: string | null;
  /** Its address, when it is not the route any more. */
  path?: string;
};
type FindSite = (route: string) => SitePlace | undefined;

/** The site's pages with the names and addresses they have now. */
export const placesNow =
  (site: FindSite, moves: Moves): FindSite =>
  (route) => {
    const p = site(route);
    return p && { ...p, name: moves.names.get(route) ?? p.name, path: moved(route, moves) };
  };

/** Home › every page above this one › the page. `site` finds a page of the code by its route. */
export function pageTrail(
  page: Pick<PageData, 'title' | 'parent_id' | 'parent_path'>,
  pages: PageListItem[],
  site: FindSite,
): { label: string; href?: string }[] {
  const up: { label: string; href?: string }[] = [];
  let parentId: string | null = page.parent_id || null;
  let route: string | null = page.parent_path || null;
  for (let i = 0; parentId && i < 10; i++) {
    const p = pages.find((x) => x.id === parentId);
    if (!p) break;
    up.unshift({ label: p.title, href: p.path });
    parentId = p.parent_id;
    route = p.parent_path;
  }
  for (let i = 0; route && i < 10; i++) {
    const p = site(route);
    if (!p) break;
    up.unshift({ label: p.name, href: p.path ?? p.route });
    route = p.parent;
  }
  return [{ label: 'Home', href: '/' }, ...up, { label: page.title || 'New page' }];
}

/** Each interlink with the address it leads to now; one to a page that is not live is left out. */
export function linkTargets(
  links: PageData['links'],
  pages: PageListItem[],
  moves: Moves = NO_MOVES,
): { text: string; href: string }[] {
  return links.flatMap((l) => {
    const href = l.page_id ? pages.find((p) => p.id === l.page_id)?.path : moved(l.href, moves);
    return href ? [{ text: l.text, href }] : [];
  });
}

/** The last part of an address. */
export const lastPart = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** The address a page gets where it stands now. */
export function pathOf(
  page: Pick<PageData, 'slug' | 'parent_id' | 'parent_path'>,
  pages: PageListItem[],
  moves: Moves = NO_MOVES,
): string {
  const base = page.parent_id
    ? (pages.find((p) => p.id === page.parent_id)?.path ?? '')
    : moved(page.parent_path, moves);
  return `${base}/${page.slug}`;
}

/** Every page inside this one, however deep. */
export function insideOf(id: string, pages: PageListItem[]): PageListItem[] {
  const out: PageListItem[] = [];
  const add = (parent: string) => {
    for (const p of pages) {
      if (p.parent_id !== parent || out.includes(p)) continue;
      out.push(p);
      add(p.id);
    }
  };
  add(id);
  return out;
}

/**
 * The list of pages with this one as it is on screen, saved or not, and the
 * pages inside it at the addresses that follow from it.
 */
export function withPage(
  pages: PageListItem[],
  id: string,
  page: PageData,
  status: PageListItem['status'],
  moves: Moves = NO_MOVES,
): PageListItem[] {
  const item: PageListItem = {
    id,
    path: pathOf(page, pages, moves),
    title: page.title || 'New page',
    parent_id: page.parent_id || null,
    parent_path: page.parent_path || null,
    show_on_parent: page.show_on_parent,
    header_place: page.header_place,
    header_label: page.header_label || null,
    footer_place: page.footer_place || null,
    noindex: page.noindex,
    redirect_to: page.redirect_to || null,
    seo_description: page.seo_description || null,
    short_answer: page.short_answer,
    design: page.design,
    updated_at: new Date().toISOString(),
    status,
    draft: status !== 'published',
  };
  const known = pages.some((p) => p.id === id);
  const next = known ? pages.map((p) => (p.id === id ? item : p)) : [...pages, item];
  for (const p of insideOf(id, next)) {
    const parent = next.find((x) => x.id === p.parent_id);
    const at = next.indexOf(p);
    next[at] = { ...p, path: `${parent?.path ?? ''}/${lastPart(p.path)}` };
  }
  return next;
}

const picture = (i: PageImage, alt: string): HeroPicture => ({
  src: mediaUrl(i.path),
  alt,
  width: i.width ?? 1600,
  height: i.height ?? 900,
});

export function heroOf(h: PageHeroSettings): Hero | null {
  if (!h.image || h.place === 'none') return null;
  return {
    place: h.place,
    image: picture(h.image, h.alt),
    phone: h.phone ? picture(h.phone, h.alt) : null,
    x: h.x,
    y: h.y,
    dark: h.dark,
  };
}
