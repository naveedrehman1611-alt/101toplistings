/**
 * Addresses of the website's own pages that changed in Admin → Pages. The old
 * address still answers with a redirect, but every link of our own should lead
 * straight to where the page is now. Pure, so the editor can use it too.
 */

type Moved = {
  route: string;
  path: string | null;
  short_name?: string;
  deleted_at: string | null;
  redirect_to: string | null;
};

export type Moves = {
  /** Old address → where it leads now. */
  to: ReadonlyMap<string, string>;
  removed: ReadonlySet<string>;
  /** Names given in the admin, by the page's route in the code. */
  names: ReadonlyMap<string, string>;
};

export const NO_MOVES: Moves = { to: new Map(), removed: new Set(), names: new Map() };

const split = (href: string): [path: string, rest: string] => {
  const at = href.search(/[?#]/);
  const path = at < 0 ? href : href.slice(0, at);
  return [path.length > 1 ? path.replace(/\/+$/, '') : path, at < 0 ? '' : href.slice(at)];
};

export function readMoves(pages: readonly Moved[]): Moves {
  const to = new Map<string, string>();
  for (const p of pages) {
    const next = p.deleted_at ? p.redirect_to : p.path;
    if (next && next !== p.route) to.set(p.route, next);
    // Removed after it was moved: links to its later address lead on too.
    if (next && p.deleted_at && p.path) to.set(p.path, next);
  }
  // A removed page may lead to one that was moved or removed after it.
  for (const [from, first] of to) {
    let href = first;
    for (let i = 0; i < 10; i++) {
      const [path, rest] = split(href);
      const next = to.get(path);
      if (!next || path === from) break;
      href = next + (/[?#]/.test(next) ? '' : rest);
    }
    to.set(from, href);
  }
  return {
    to,
    removed: new Set(
      pages.flatMap((p) => (p.deleted_at ? [p.route, ...(p.path ? [p.path] : [])] : [])),
    ),
    names: new Map(pages.flatMap((p) => (p.short_name ? [[p.route, p.short_name] as const] : []))),
  };
}

/** The address a link should have now. Anything but one of our moved pages is kept as it is. */
export function moved(href: string, moves: Moves): string {
  if (!moves.to.size || !href.startsWith('/')) return href;
  const [path, rest] = split(href);
  const next = moves.to.get(path);
  return next ? next + (/[?#]/.test(next) ? '' : rest) : href;
}

/** The same for every link and button in the blocks of an article. */
export function movedBlocks<T>(value: T, moves: Moves): T {
  if (!moves.to.size || !value) return value;
  if (typeof value === 'string') return movedText(value, moves) as T;
  if (Array.isArray(value)) return value.map((v) => movedBlocks(v, moves)) as T;
  if (typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [
      k,
      (k === 'href' || k === 'url') && typeof v === 'string'
        ? moved(v, moves)
        : movedBlocks(v, moves),
    ]),
  ) as T;
}

/** The same for the `[words](/address)` links inside a text. */
export function movedText(text: string, moves: Moves): string {
  if (!moves.to.size || !text.includes('](/')) return text;
  return text.replace(/\]\((\/[^\s)]*)/g, (_, href: string) => `](${moved(href, moves)}`);
}

/** Whether a link leads to a page that was removed; such links are left out of menus and lists. */
export const isRemoved = (href: string, moves: Moves) => moves.removed.has(split(href)[0]);
