import { NO_MOVES, isRemoved, moved, type Moves } from './moves';

/**
 * The header's links as a tree: the links of the menu in Admin → Menus, and the
 * pages made in Admin → Pages under the link of the page they stand in. The
 * live site and the admin's preview both draw this one tree, so what the
 * preview shows is what publishing gives. Pure, and safe on server and client.
 */

/** The services hub, whose link becomes the big Services menu. */
export const SERVICES_BASE = '/seo-services';

/** A row of menu_items. */
export type MenuRow = {
  id: string;
  label: string;
  url: string;
  sort_order: number;
  parent_id: string | null;
  page_id: string | null;
};

/** What the header needs to know of a page made in the admin. */
export type NavPage = {
  id: string;
  path: string;
  title: string;
  parent_id: string | null;
  parent_path: string | null;
  header_place: 'none' | 'own' | 'parent' | 'link';
  header_label: string | null;
  draft: boolean;
};

export type NavItem = {
  label: string;
  url: string;
  children: NavItem[];
  /** The link to one of the two hubs, which opens a big menu in the header. */
  menu?: 'services' | 'tools';
  /** The menu_items row, for the admin's order buttons. */
  id?: string;
  page_id?: string;
  /** Only ever set in the preview. */
  draft?: boolean;
};

/** An address without its query, fragment or closing slash. */
const address = (url: string) => url.split(/[?#]/)[0].replace(/(.)\/+$/, '$1');

export function buildNavTree(
  rows: MenuRow[],
  pages: NavPage[],
  {
    drafts = false,
    moves = NO_MOVES,
    held = {},
    menus = {},
  }: {
    /** Pages that are not published yet, for the preview. */
    drafts?: boolean;
    /** Pages of the site whose address was changed, or that were removed. */
    moves?: Moves;
    /** By route: the pages a link already leads to, whose own pages it takes too. */
    held?: Record<string, string[]>;
    /** By address: the links that open one of the big menus. */
    menus?: Record<string, NavItem['menu']>;
  } = {},
): NavItem[] {
  const addressOf = (route: string) => moved(route, moves);
  const heldAt = new Map(Object.entries(held).map(([route, all]) => [addressOf(route), all]));
  const shown = pages.filter((p) => drafts || !p.draft);
  const byId = new Map(shown.map((p) => [p.id, p]));
  // Not a subtraction: the first and last places are infinite.
  const sorted = rows
    .filter((r) => r.page_id || !isRemoved(r.url, moves))
    .sort((a, b) => (a.sort_order === b.sort_order ? 0 : a.sort_order < b.sort_order ? -1 : 1));
  const rowIds = new Set(sorted.map((r) => r.id));
  const placed = new Set<string>();

  const fromPage = (p: NavPage, row?: MenuRow): NavItem => {
    placed.add(p.id);
    return {
      label: p.header_label || p.title,
      url: p.path,
      children: [],
      ...(row ? { id: row.id } : {}),
      page_id: p.id,
      ...(p.draft ? { draft: true } : {}),
    };
  };

  const items = (parent: string | null): NavItem[] =>
    sorted
      // A row whose parent is gone or hidden is not lost with it.
      .filter((r) => (r.parent_id && rowIds.has(r.parent_id) ? r.parent_id : null) === parent)
      .flatMap((r): NavItem[] => {
        const page = r.page_id ? byId.get(r.page_id) : undefined;
        if (r.page_id && (!page || !['own', 'link'].includes(page.header_place))) return [];
        const url = addressOf(r.url);
        const menu = parent ? undefined : menus[address(url)];
        const item: NavItem = page
          ? fromPage(page, r)
          : {
              label: r.label,
              url,
              children: [],
              ...(r.id ? { id: r.id } : {}),
              ...(menu ? { menu } : {}),
            };
        if (r.id) item.children = items(r.id);
        return [item];
      });
  const tree = items(null);

  // Pages under their main page, however deep. The first link to a page holds them.
  const parentOf = (p: NavPage) =>
    p.parent_id ? byId.get(p.parent_id)?.path : p.parent_path && addressOf(p.parent_path);
  const used = new Set<string>();
  const fill = (list: NavItem[]) => {
    for (const item of list) {
      const here = address(item.url);
      if (!used.has(here)) {
        used.add(here);
        const under = new Set([here, ...(heldAt.get(here) ?? []).map(addressOf)]);
        for (const p of shown) {
          if (p.header_place !== 'parent' || placed.has(p.id)) continue;
          const parent = parentOf(p);
          if (parent && under.has(parent)) item.children.push(fromPage(p));
        }
      }
      fill(item.children);
    }
  };
  fill(tree);
  return tree;
}

export type NavFrame = {
  /** Names for the three links the header always has, when the menu has none of its own. */
  home: string;
  services: string;
  tools: string;
  toolsBase: string;
  /** Pages one of the big menus leads to: a page made inside one of them stands in that menu. */
  held: Record<string, string[]>;
  moves: Moves;
};

/**
 * The menu of the header or the phone drawer, whole: Home first unless the
 * admin has linked it, and both big menus last when the admin has no link to
 * their hub, so that everything the header draws is one list.
 */
export function siteNav(
  rows: MenuRow[],
  pages: NavPage[],
  frame: NavFrame,
  drafts = false,
): NavItem[] {
  const { moves } = frame;
  // By its first address or the one it has now; none when the page was removed.
  const has = (url: string) =>
    isRemoved(url, moves) ||
    rows.some((r) => !r.parent_id && [url, moved(url, moves)].includes(address(r.url)));
  const row = (label: string, url: string, sort_order: number): MenuRow => ({
    id: '',
    label,
    url,
    sort_order,
    parent_id: null,
    page_id: null,
  });
  const all = [
    ...(has('/') ? [] : [row(frame.home, '/', -Infinity)]),
    ...rows,
    ...(has(SERVICES_BASE) ? [] : [row(frame.services, SERVICES_BASE, Number.MAX_VALUE)]),
    ...(has(frame.toolsBase) ? [] : [row(frame.tools, frame.toolsBase, Infinity)]),
  ];
  return buildNavTree(all, pages, {
    drafts,
    moves,
    held: frame.held,
    menus: {
      [moved(SERVICES_BASE, moves)]: 'services',
      [moved(frame.toolsBase, moves)]: 'tools',
    },
  });
}

/** Every link under one, deepest first level by level, with how deep it is. */
export function flatten(items: NavItem[], depth = 0): { item: NavItem; depth: number }[] {
  return items.flatMap((item) => [{ item, depth }, ...flatten(item.children, depth + 1)]);
}

/** A link in the menu, and where a page's own link goes when it has none yet. */
const isBlog = (r: MenuRow) => address(r.url) === '/blog';

/**
 * The rows of one menu with this page's link where its settings put it: in its
 * old place, else before Blog. Rows that had to move have a new sort_order.
 * `under` is the link it stands beneath; a menu without that link shows it on
 * its own. Used on save and by the preview, so both give the same menu.
 */
export function placePage(
  rows: MenuRow[],
  page: Pick<NavPage, 'id' | 'path' | 'title' | 'header_place' | 'header_label'>,
  under: string | null,
): MenuRow[] {
  const old = rows.find((r) => r.page_id === page.id);
  const rest = rows.filter((r) => r !== old);
  if (page.header_place !== 'own' && page.header_place !== 'link') return rest;
  const parent =
    page.header_place === 'link' && under
      ? (rest.find((r) => !r.parent_id && address(r.url) === address(under)) ?? null)
      : null;
  const row: MenuRow = {
    id: old?.id ?? '',
    label: (page.header_label || page.title).slice(0, 60),
    url: page.path,
    sort_order: old?.sort_order ?? 0,
    parent_id: parent?.id ?? null,
    page_id: page.id,
  };
  return settle(rows, old, row);
}

/** The rows with this one in its old place, else before Blog. */
function settle(rows: MenuRow[], old: MenuRow | undefined, row: MenuRow): MenuRow[] {
  if (old && old.parent_id === row.parent_id) return rows.map((r) => (r === old ? row : r));

  const rest = rows.filter((r) => r !== old);
  const beside = rest
    .filter((r) => r.parent_id === row.parent_id)
    .sort((a, b) => a.sort_order - b.sort_order);
  const blog = row.parent_id ? -1 : beside.findIndex(isBlog);
  beside.splice(blog < 0 ? beside.length : blog, 0, row);
  // Ten apart, as the menu screen does it.
  const order = new Map(beside.map((r, i) => [r, (i + 1) * 10]));
  return [...rest, row].map((r) => {
    const sort_order = order.get(r);
    return sort_order === undefined || sort_order === r.sort_order ? r : { ...r, sort_order };
  });
}

/** Where a page of the website stands in the header. `under` is the address of the link above it. */
export type HeaderSpot = { place: 'none' | 'own' | 'link'; under: string; label: string };

/** Whether a menu link opens one of these addresses. One to a place on a page does not count. */
const leadsTo = (r: MenuRow, addresses: string[]) =>
  !r.page_id && !/[?#]/.test(r.url) && addresses.includes(address(r.url));

/** The link of a page of the website in a menu, by its address: such links carry no page id. */
export function spotOf(rows: MenuRow[], addresses: string[]): HeaderSpot {
  const row = rows.find((r) => leadsTo(r, addresses));
  if (!row) return { place: 'none', under: '', label: '' };
  const above = row.parent_id ? rows.find((r) => r.id === row.parent_id) : undefined;
  return above
    ? { place: 'link', under: address(above.url), label: row.label }
    : { place: 'own', under: '', label: row.label };
}

/** The same as placePage for a page of the website: the menu with its link where `spot` says. */
export function placeSitePage(
  rows: MenuRow[],
  page: { addresses: string[]; url: string },
  spot: HeaderSpot,
): MenuRow[] {
  if (spot.place === 'none') return rows.filter((r) => !leadsTo(r, page.addresses));
  const old = rows.find((r) => leadsTo(r, page.addresses));
  const parent =
    spot.place === 'link'
      ? rows.find((r) => r !== old && !r.parent_id && address(r.url) === address(spot.under))
      : undefined;
  if (!old && page.url === '/') {
    // The homepage is the first link until someone moves it.
    const sort_order = Math.min(0, ...rows.map((r) => r.sort_order)) - 10;
    const home = { id: '', label: spot.label.slice(0, 60), url: '/', sort_order };
    return [{ ...home, parent_id: null, page_id: null }, ...rows];
  }
  return settle(rows, old, {
    id: old?.id ?? '',
    label: spot.label.slice(0, 60),
    url: old?.url ?? page.url,
    sort_order: old?.sort_order ?? 0,
    parent_id: parent?.id ?? null,
    page_id: null,
  });
}

/**
 * What the phone menu does when a page's link in the header changes: it follows
 * when the link comes, goes or moves, and takes the new name when it had the old
 * one. Null: it stays as it is.
 */
export function phoneSpot(
  rows: MenuRow[],
  addresses: string[],
  before: HeaderSpot,
  now: HeaderSpot,
): HeaderSpot | null {
  if (before.place === now.place && before.under === now.under) {
    const here = spotOf(rows, addresses);
    return here.place !== 'none' && here.label === before.label && before.label !== now.label
      ? { ...here, label: now.label }
      : null;
  }
  return now;
}
