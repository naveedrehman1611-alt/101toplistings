import { notFound } from 'next/navigation';
import { InsideList } from '@/components/pages-inside';
import { SiteFooter, SiteHeader } from '@/components/site-frame';
import { siteRoutePage } from '@/components/site-routes';
import { getCurrentUser, roleAtLeast } from '@/lib/auth';
import { phoneSpot, placeSitePage } from '@/lib/nav-tree';
import { allPages, menuRows } from '@/lib/page-editor-data';
import { cardsInside } from '@/lib/page-tree';
import {
  parseSiteData,
  previewOf,
  readOriginals,
  readTables,
  siteData,
  siteSpec,
} from '@/lib/site-edit-data';
import { getMoves } from '@/lib/site-settings';
import { createClient } from '@/lib/supabase-server';
import { PreviewRefresh } from './preview-refresh';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Preview',
  robots: { index: false, follow: false },
};

/**
 * A page of the website with the changes somebody is making to it: the page
 * itself, from its own file, with their words and settings in place of the saved
 * ones. `view` is "saved" for the page as it is now, and "original" for the page
 * as it was before the page manager. Everyone but an editor gets a 404.
 */
export default async function SitePagePreview({
  params,
  searchParams,
}: {
  params: Promise<{ route?: string[] }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const [{ route: parts = [] }, { view }, user] = await Promise.all([
    params,
    searchParams,
    getCurrentUser(),
  ]);
  if (!user || !roleAtLeast(user.role, 'editor')) notFound();
  const route = `/${parts.join('/')}`;
  const spec = siteSpec(route);
  if (!spec) notFound();

  const db = await createClient();
  const [tables, menus, pages, moves, unsaved, originals] = await Promise.all([
    readTables(db),
    menuRows(db),
    allPages(db),
    getMoves(),
    view ? null : db.from('page_previews').select('data').eq('page_key', route).maybeSingle(),
    view === 'original' ? readOriginals(db, route) : null,
  ]);
  const settings = tables.settings.get(route) ?? null;
  const path = settings?.path ?? route;
  const saved = siteData(spec, tables.stateOf(route), path);
  const first = originals?.get(route);
  const data = first
    ? siteData(spec, first, path)
    : unsaved?.data
      ? parseSiteData(spec, unsaved.data.data)
      : saved;

  const addresses = tables.addressesOf(route);
  const phone = phoneSpot(menus.mobile, addresses, saved.header, data.header);
  const spot = { addresses, url: path };
  const frame = {
    header: placeSitePage(menus.header, spot, data.header),
    mobile: phone ? placeSitePage(menus.mobile, spot, phone) : menus.mobile,
    pages,
  };
  const cards = cardsInside({ route }, pages);
  const page = await siteRoutePage(route, previewOf(route, data, settings));

  return (
    <>
      <PreviewRefresh />
      {data.design.menu ? <SiteHeader preview={frame} /> : null}
      {page}
      {cards.length ? (
        <InsideList name={data.short_name || moves.names.get(route) || spec.name} cards={cards} />
      ) : null}
      {data.design.footer ? <SiteFooter preview={frame} /> : null}
    </>
  );
}
