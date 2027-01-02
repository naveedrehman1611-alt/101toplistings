import 'server-only';
import type { ComponentType } from 'react';
import type { Metadata } from 'next';
import { TOOLS_BASE } from '@/lib/free-tools';
import { SERVICES_BASE } from '@/lib/nav-tree';
import { renderScope, type SitePreview } from '@/lib/render-scope';
import { WEB_DEVELOPMENT_BASE } from '@/lib/service-pages';

/*
 * The website's own pages by their route, for the two places that draw one at
 * another address: a page that was moved in Admin → Pages, and the admin's
 * preview. Each file is loaded only when its page is asked for.
 */

type Props = {
  params: Promise<Record<string, string>>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
type PageFile = {
  default: ComponentType<never>;
  generateMetadata?: (props: never) => Promise<Metadata>;
  metadata?: Metadata;
};

const FILES: Record<string, () => Promise<PageFile>> = {
  '/': () => import('@/app/page'),
  '/about': () => import('@/app/about/page'),
  '/add-business': () => import('@/app/add-business/page'),
  '/advertising-policy': () => import('@/app/advertising-policy/page'),
  '/blog': () => import('@/app/blog/page'),
  '/blog/business-directory': () => import('@/app/blog/business-directory/page'),
  '/blog/digital-marketing': () => import('@/app/blog/digital-marketing/page'),
  '/blog/seo': () => import('@/app/blog/seo/page'),
  '/business-categories': () => import('@/app/business-categories/page'),
  '/business-directory': () => import('@/app/business-directory/page'),
  '/claim-business': () => import('@/app/claim-business/page'),
  '/contact': () => import('@/app/contact/page'),
  '/cookie-policy': () => import('@/app/cookie-policy/page'),
  '/digital-marketing': () => import('@/app/digital-marketing/page'),
  '/featured-businesses': () => import('@/app/featured-businesses/page'),
  [TOOLS_BASE]: () => import('@/app/free-tools/page'),
  [`${TOOLS_BASE}/keyword-density-checker`]: () =>
    import('@/app/free-tools/keyword-density-checker/page'),
  [`${TOOLS_BASE}/meta-tag-generator`]: () => import('@/app/free-tools/meta-tag-generator/page'),
  [`${TOOLS_BASE}/mobile-friendly-test`]: () =>
    import('@/app/free-tools/mobile-friendly-test/page'),
  [`${TOOLS_BASE}/robots-txt-generator`]: () =>
    import('@/app/free-tools/robots-txt-generator/page'),
  [`${TOOLS_BASE}/schema-markup-generator`]: () =>
    import('@/app/free-tools/schema-markup-generator/page'),
  [`${TOOLS_BASE}/url-slug-generator`]: () => import('@/app/free-tools/url-slug-generator/page'),
  [`${TOOLS_BASE}/website-speed-test`]: () => import('@/app/free-tools/website-speed-test/page'),
  '/listing-policy': () => import('@/app/listing-policy/page'),
  '/locations': () => import('@/app/locations/page'),
  '/login': () => import('@/app/login/page'),
  '/pricing': () => import('@/app/pricing/page'),
  '/privacy': () => import('@/app/privacy/page'),
  '/projects': () => import('@/app/projects/page'),
  '/refund-policy': () => import('@/app/refund-policy/page'),
  '/register': () => import('@/app/register/page'),
  '/seo-audit': () => import('@/app/seo-audit/page'),
  [SERVICES_BASE]: () => import('@/app/seo-services/page'),
  '/service-terms': () => import('@/app/service-terms/page'),
  '/terms': () => import('@/app/terms/page'),
  [WEB_DEVELOPMENT_BASE]: () => import('@/app/web-development-services/page'),
};

function find(
  route: string,
): { load: () => Promise<PageFile>; params: Record<string, string> } | null {
  if (Object.hasOwn(FILES, route)) return { load: FILES[route], params: {} };
  const at = route.lastIndexOf('/');
  const [base, slug] = [route.slice(0, at), route.slice(at + 1)];
  if (base === SERVICES_BASE) {
    return { load: () => import('@/app/seo-services/[slug]/page'), params: { slug } };
  }
  if (base === WEB_DEVELOPMENT_BASE) {
    return { load: () => import('@/app/web-development-services/[slug]/page'), params: { slug } };
  }
  return null;
}

/** The search title and description of a page of the website, wherever it is drawn. */
export async function siteRouteMetadata(route: string): Promise<Metadata | null> {
  const found = find(route);
  if (!found) return null;
  const file = await found.load();
  const props: Props = {
    params: Promise.resolve(found.params),
    searchParams: Promise.resolve({}),
  };
  return file.generateMetadata ? file.generateMetadata(props as never) : (file.metadata ?? {});
}

/**
 * A page of the website itself, at another address than its own. `preview` are
 * texts and settings nobody has saved yet, for the admin's preview.
 */
export async function siteRoutePage(route: string, preview: SitePreview | null = null) {
  const found = find(route);
  if (!found) return null;
  // Before the page runs: it reads both.
  Object.assign(renderScope(), { at: route, preview });
  const Page = (await found.load()).default as ComponentType<Props>;
  return <Page params={Promise.resolve(found.params)} searchParams={Promise.resolve({})} />;
}

/**
 * The title and description the page has without the ones saved for search
 * engines, for the editor: they are what an empty field gives.
 */
export async function ownMetadata(route: string): Promise<{
  title: string | { absolute: string };
  description: string;
}> {
  const scope = renderScope();
  const before = { ...scope };
  Object.assign(scope, {
    at: route,
    preview: { route, rows: new Map(), settings: null, ownMeta: true, marked: false },
  });
  try {
    const { title, description } = (await siteRouteMetadata(route)) ?? {};
    return {
      title:
        title && typeof title === 'object' && 'absolute' in title && title.absolute
          ? { absolute: title.absolute }
          : typeof title === 'string'
            ? title
            : '',
      description: description ?? '',
    };
  } finally {
    Object.assign(scope, before);
  }
}
