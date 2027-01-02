import { LIVE_TOOLS, TOOLS_BASE, toolHref } from './free-tools';
import { POLICIES } from './policy-pages';
import { SERVICE_PAGES } from './service-pages';

/**
 * The pages that are part of the code, as Admin → Pages lists them. Listings,
 * categories, cities, blog posts and search results have screens of their own.
 */

export type SitePage = {
  route: string;
  /** What menus, breadcrumbs and cards call it. */
  name: string;
  /** The page it stands inside, or null for a main page. */
  parent: string | null;
  /**
   * The site's own work runs on it (a form, signing in, a live list), so its
   * address cannot change and it cannot be removed.
   */
  fixed: boolean;
};

const MAIN: [route: string, name: string, fixed?: 'fixed'][] = [
  ['/', 'Homepage', 'fixed'],
  ['/business-directory', 'Business Directory', 'fixed'],
  ['/add-business', 'Add Your Business', 'fixed'],
  ['/business-categories', 'Business Categories', 'fixed'],
  ['/locations', 'Locations', 'fixed'],
  ['/claim-business', 'Claim Your Listing', 'fixed'],
  ['/featured-businesses', 'Featured Businesses'],
  ['/seo-services', 'SEO Services'],
  ['/digital-marketing', 'Digital Marketing'],
  ['/web-development-services', 'Web Development'],
  ['/seo-audit', 'Free SEO Audit'],
  ['/pricing', 'Pricing'],
  [TOOLS_BASE, 'Free SEO Tools'],
  ['/blog', 'Blog', 'fixed'],
  ['/blog/business-directory', 'Directory Guides', 'fixed'],
  ['/blog/seo', 'SEO Guides', 'fixed'],
  ['/blog/digital-marketing', 'Digital Marketing Guides', 'fixed'],
  ['/about', 'About Us'],
  ['/projects', 'Our Projects', 'fixed'],
  ['/contact', 'Contact Us', 'fixed'],
  ['/login', 'Sign In', 'fixed'],
  ['/register', 'Create an Account', 'fixed'],
];

const FIXED_POLICIES = new Set(['/privacy', '/terms']);

const inside = (route: string, all: Set<string>): string | null => {
  const up = route.slice(0, route.lastIndexOf('/'));
  return up && all.has(up) ? up : null;
};

export const SITE_PAGES: SitePage[] = (() => {
  const main = MAIN.map(([route, name, fixed]) => ({ route, name, fixed: fixed === 'fixed' }));
  const listed = new Set(main.map((p) => p.route));
  const rest = [
    ...SERVICE_PAGES.map((s) => ({ route: s.path as string, name: s.name, fixed: false })),
    ...LIVE_TOOLS.map((t) => ({ route: toolHref(t), name: t.name, fixed: false })),
    ...POLICIES.map((p) => ({
      route: p.path as string,
      name: p.title as string,
      fixed: FIXED_POLICIES.has(p.path),
    })),
  ].filter((p) => !listed.has(p.route));
  const all = [...main, ...rest];
  const routes = new Set(all.map((p) => p.route));
  return all.map((p) => ({ ...p, parent: inside(p.route, routes) }));
})();

const BY_ROUTE = new Map(SITE_PAGES.map((p) => [p.route, p]));
export const sitePage = (route: string): SitePage | undefined => BY_ROUTE.get(route);

/**
 * Pages a new page can be made inside. Not the homepage or the ones for signing
 * in; and what stands under the blog and the projects is made on their screens.
 */
/** Where a page of the website is edited. */
export const editSitePage = (route: string, tab?: string) =>
  `/admin/pages/site${route === '/' ? '' : route}${tab ? `?tab=${tab}` : ''}`;

export const PARENT_PAGES = SITE_PAGES.filter(
  (p) => !/^\/(?:$|login$|register$|projects$|blog(?:\/|$))/.test(p.route),
);
export const canHoldPages = (route: string) => PARENT_PAGES.some((p) => p.route === route);

/**
 * First parts of an address that belong to the code or to the data behind it. A
 * new main page cannot take one of them, whatever it is called.
 */
export const RESERVED_ROOTS = new Set([
  ...SITE_PAGES.flatMap((p) => p.route.split('/').filter(Boolean).slice(0, 1)),
  'admin',
  'api',
  'auth',
  'category',
  'city',
  'dashboard',
  'forgot-password',
  'icon',
  'indexnow',
  'listing',
  'opengraph-image',
  'order',
  'page-preview',
  'reset-password',
  'robots',
  'search',
  'sitemap',
]);
