import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { permanentRedirect, redirect } from 'next/navigation';
import { CustomPageView } from '@/components/custom-page';
import { CustomPageSchema } from '@/components/custom-page-schema';
import {
  customPageMetadata,
  getLivePages,
  getPageAt,
  pageExtras,
  type FullPage,
} from '@/lib/custom-pages';
import { movedBlocks } from '@/lib/moves';
import {
  cardsInside,
  heroOf,
  linkTargets,
  pageTrail,
  placesNow,
  type PageListItem,
} from '@/lib/page-tree';
import { sitePage } from '@/lib/site-pages';
import { getMoves, getSiteSettings } from '@/lib/site-settings';
import { siteRouteMetadata, siteRoutePage } from '@/components/site-routes';

/*
 * Pages made in Admin → Pages, and the website's own that were moved there, for
 * the routes that can meet their addresses: the catch-all, and the [slug] routes
 * of the services. Each asks here before it answers with a 404.
 */

/** The page of the website that was moved to this address; one removed since leads on. */
async function movedHere(path: string): Promise<string | null> {
  for (const s of (await getSiteSettings()).values()) {
    if (s.path !== path) continue;
    if (!s.deleted_at) return s.route;
    permanentRedirect((await getMoves()).to.get(path) ?? '/');
  }
  return null;
}

export async function customMetadata(path: string): Promise<Metadata | null> {
  const route = await movedHere(path);
  if (route) return siteRouteMetadata(route);
  const page = await getPageAt(path);
  return page && !page.data.redirect_to ? customPageMetadata(page) : null;
}

/** The published page at this address, or null. A page sent elsewhere goes there. */
export async function customPageAt(path: string): Promise<ReactNode | null> {
  const route = await movedHere(path);
  if (route) return siteRoutePage(route);
  const page = await getPageAt(path);
  if (!page) {
    // Addresses are saved in small letters; one typed with capitals is the same page.
    const lower = path.toLowerCase();
    if (
      lower !== path &&
      ((await getLivePages()).some((p) => p.path === lower) || (await movedHere(lower)))
    ) {
      permanentRedirect(lower);
    }
    return null;
  }
  const { redirect_to: to, redirect_code: code } = page.data;
  // Next.js answers 308 for 301 and 307 for 302; search engines read them alike.
  if (to) (code === 302 ? redirect : permanentRedirect)(to);
  return <CustomPageBody page={page} pages={await getLivePages()} />;
}

/** The page with its structured data; `pages` are the ones its links may lead to. */
export async function CustomPageBody({
  page,
  pages,
  preview = false,
}: {
  page: FullPage;
  pages: PageListItem[];
  preview?: boolean;
}) {
  const moves = await getMoves();
  const p = movedBlocks(page.data, moves);
  const trail = pageTrail(p, pages, placesNow(sitePage, moves));
  const extras = await pageExtras(p.content, cardsInside({ id: page.id }, pages), preview);
  return (
    <>
      <CustomPageSchema page={page} trail={trail} pages={pages} />
      <CustomPageView
        page={p}
        hero={heroOf(p.hero)}
        trail={trail}
        links={linkTargets(p.links, pages, moves)}
        extras={extras}
        updated={page.updated_at}
      />
    </>
  );
}
