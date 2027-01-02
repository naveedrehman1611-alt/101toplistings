import 'server-only';
import type { MediaOption } from '@/components/admin/media-select';
import { check } from './action-flow';
import { getPageContent } from './content/get';
import { FOOTER_PLACES } from './custom-page';
import type { OldAddress } from './custom-page-actions';
import { mediaUrl } from './media';
import { pathnameOf } from './page-address';
import type { PageVersion } from './page-editor-data';
import {
  alwaysThere,
  keepOriginals,
  readOriginals,
  readTables,
  siteData,
  siteSpec,
  stampOf,
} from './site-edit-data';
import { changesOf, countChanges, type SiteData, type SiteSpec } from './site-edit';
import { SITE_PAGES, sitePage } from './site-pages';
import type { Db } from './page-action';
import { createClient } from './supabase-server';

/** A page of the website for its editor: as it is, as it was first, and what leads to it. */
export type SitePageToEdit = {
  spec: SiteSpec;
  /** Its address now. */
  path: string;
  data: SiteData;
  /** As it was the day the page manager came. */
  original: SiteData;
  /** Tells a save whether somebody else saved the page meanwhile. */
  stamp: string;
  locked: boolean;
  /** Where its visitors go, once it was removed. */
  removed: string | null;
  /** The header has a link to it whatever the menu says. */
  always: boolean;
  versions: PageVersion[];
  /** Links to it that are not in the header: where they are, and how. */
  from: [name: string, where: string][];
  oldAddresses: OldAddress[];
  media: MediaOption[];
};

export async function getSitePageToEdit(route: string): Promise<SitePageToEdit | null> {
  const spec = siteSpec(route);
  if (!spec) return null;
  const db = await createClient();
  await keepOriginals(db);
  const tables = await readTables(db);
  const settings = tables.settings.get(route);
  const path = settings?.path ?? route;
  const state = tables.stateOf(route);
  const [originals, versions, old, media, always, words] = await Promise.all([
    readOriginals(db, route),
    db
      .from('custom_page_versions')
      .select('id, saved_at, who:profiles(display_name)')
      .eq('route', route)
      .eq('is_original', false)
      .order('saved_at', { ascending: false }),
    db.from('redirects').select('id, source, hits').eq('destination', path).order('source'),
    db.from('media').select('id, path, alt').order('created_at', { ascending: false }).limit(500),
    alwaysThere(),
    getPageContent('site'),
  ]);
  const here = (href: string) => [route, path].includes(pathnameOf(href));
  return {
    spec,
    path,
    data: siteData(spec, state, path),
    // Its address then was the one the code gives it.
    original: siteData(spec, originals.get(route) ?? state, route),
    stamp: stampOf(state, path),
    locked: settings?.locked ?? false,
    removed: settings?.deleted_at ? (settings.redirect_to ?? '/') : null,
    always: always.has(route),
    from: [
      ...FOOTER_PLACES.filter((id) => words[id].links.some((l) => here(l.link.href))).map(
        (id): [string, string] => ['Footer', words[id].heading || 'Extra column'],
      ),
      ...[...tables.settings.values()]
        .filter((s) => s.route !== route && !s.deleted_at)
        .flatMap((s) =>
          s.links
            .filter((l) => here(l.href))
            .map((l): [string, string] => [
              s.short_name || sitePage(s.route)?.name || s.route,
              `the words “${l.text}”`,
            ]),
        ),
    ],
    versions: check(versions)!.map((v) => ({
      id: v.id,
      saved_at: v.saved_at,
      by: (v.who as unknown as { display_name: string | null } | null)?.display_name ?? '',
    })),
    oldAddresses: (check(old) ?? []) as OldAddress[],
    media: (check(media) as { id: string; path: string; alt: string | null }[]).map((m) => ({
      id: m.id,
      url: mediaUrl(m.path),
      alt: m.alt,
    })),
  };
}

/** A page of the website in the list of pages. */
export type SiteListItem = {
  route: string;
  name: string;
  path: string;
  parent: string | null;
  locked: boolean;
  removed: string | null;
  noindex: boolean;
  /** What changed since the page manager came, in words. */
  changes: string;
};

/** Every page of the website as it is now; the originals are kept the first time. */
export async function siteList(db: Db): Promise<SiteListItem[]> {
  await keepOriginals(db);
  const [tables, originals] = await Promise.all([readTables(db), readOriginals(db)]);
  return SITE_PAGES.map(({ route, name, parent }) => {
    const settings = tables.settings.get(route);
    const path = settings?.path ?? route;
    const spec = siteSpec(route);
    const first = originals.get(route);
    const state = tables.stateOf(route);
    return {
      route,
      name: settings?.short_name || name,
      path,
      parent,
      locked: settings?.locked ?? false,
      removed: settings?.deleted_at ? (settings.redirect_to ?? '/') : null,
      noindex: Boolean(state.seo?.robots?.includes('noindex')),
      changes:
        spec && first
          ? countChanges(changesOf(spec, siteData(spec, first, route), siteData(spec, state, path)))
          : '',
    };
  });
}
