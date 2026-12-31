import 'server-only';
import { check } from './action-flow';
import { FormError } from './form-data';
import { LEGACY_REDIRECTS } from './legacy-redirects';
import { MAX_SOURCE_LENGTH } from './redirects';
import { RESERVED_ROOTS, sitePage } from './site-pages';
import type { createClient } from './supabase-server';

type Db = Awaited<ReturnType<typeof createClient>>;

/** What already answers at an address, in words for the admin; null when it is free. */
export type Taken = { why: string; href?: string };

const legacy = (path: string) =>
  LEGACY_REDIRECTS.find((r) =>
    new RegExp(
      `^${r.source.replace(/\/:[a-z]+\*/gi, '(?:/.*)?').replace(/:[a-z]+/gi, '[^/]+')}$`,
    ).test(path),
  );

/** Whether a page made here can stand at this address. `id` is the page itself. */
export async function addressTaken(
  supabase: Db,
  path: string,
  id: string | null,
): Promise<Taken | null> {
  const own = sitePage(path);
  if (own) return { why: `${path} is the address of “${own.name}”.`, href: own.route };
  const parts = path.split('/').filter(Boolean);
  if (parts.length === 1 && RESERVED_ROOTS.has(parts[0])) {
    return { why: `${path} is used by the website itself.` };
  }
  const old = legacy(path);
  if (old) return { why: `${path} is an old address that leads to ${old.destination}.` };

  let others = supabase.from('custom_pages').select('id, title').eq('path', path);
  if (id) others = others.neq('id', id);
  const [page, moved, rule, mine] = await Promise.all([
    others.limit(1).maybeSingle(),
    supabase.from('site_page_settings').select('route').eq('path', path).maybeSingle(),
    supabase.from('redirects').select('destination').eq('source', path).maybeSingle(),
    id
      ? supabase.from('custom_pages').select('path').eq('id', id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  const other = check(page);
  if (other) {
    return {
      why: `${path} is the address of your page “${other.title || 'Untitled'}”.`,
      href: `/admin/pages/${other.id}`,
    };
  }
  const site = check(moved);
  if (site) {
    return { why: `${path} is the address of “${sitePage(site.route)?.name ?? site.route}”.` };
  }
  // Its own old address is free for it: the page moves back, and that rule goes.
  const to = check(rule)?.destination;
  if (to && to !== check(mine)?.path) {
    return {
      why: `${path} already redirects to ${to}. Delete that rule in Redirects first, or choose another address.`,
    };
  }
  return null;
}

/**
 * Follows an address the way a visitor's browser would and says whether it
 * comes back to `home`. Stops at the first page that opens.
 */
export async function leadsBack(supabase: Db, from: string, home: string): Promise<boolean> {
  let at = from;
  for (let hop = 0; hop < 10; hop++) {
    if (at === home) return true;
    const page = check(
      await supabase.from('custom_pages').select('redirect_to').eq('path', at).maybeSingle(),
    );
    const to = page
      ? page.redirect_to
      : sitePage(at)
        ? null
        : check(
            await supabase.from('redirects').select('destination').eq('source', at).maybeSingle(),
          )?.destination;
    if (!to || !to.startsWith('/')) return false;
    at = new URL(to, 'http://localhost').pathname.replace(/(.)\/+$/, '$1');
  }
  return true;
}

/** An address of a page, as redirects compare it. */
export const pathnameOf = (href: string) =>
  new URL(href, 'http://localhost').pathname.replace(/(.)\/+$/, '$1');

export function checkLength(path: string) {
  if (path.length > Math.min(300, MAX_SOURCE_LENGTH)) {
    throw new FormError('The address is too long. Make the last part shorter.');
  }
}
