import { getBlogPosts, getSettings, settingText } from '@/lib/queries';
import { getPageContent } from '@/lib/content/get';
import { getProjects } from '@/lib/projects';
import { SITE_URL } from '@/lib/supabase';
import { SERVICE_PAGES, WEB_DEVELOPMENT_BASE } from '@/lib/service-pages';
import { LIVE_TOOLS, TOOLS_BASE, toolHref } from '@/lib/free-tools';
import { isRemoved, moved } from '@/lib/moves';
import { shownPages, shownTools } from '@/lib/shown-pages';
import { getMoves } from '@/lib/site-settings';

/**
 * /llms.txt (llmstxt.org): a plain Markdown map of the site for AI assistants
 * and answer engines, built from the same lists as the sitemap so it never
 * names a page that does not exist.
 */

export const revalidate = 3600;

const line = (name: string, path: string, note?: string) =>
  `- [${name}](${SITE_URL}${path})${note ? `: ${note}` : ''}`;

export async function GET() {
  const [settings, posts, about, projects, moves] = await Promise.all([
    getSettings(),
    getBlogPosts(),
    getPageContent('about'),
    getProjects(),
    getMoves(),
  ]);
  const brand = settingText(settings, 'brand.name', 'RankYouSite');
  const summary =
    settingText(settings, 'seo.default_description').trim() ||
    'A free worldwide business directory and an SEO agency for small and growing businesses.';
  const founder = about.founder.visible && about.founder.name ? about.founder : null;
  const services = shownPages(SERVICE_PAGES, moves);
  const webPages = services.filter((s) => s.category === 'web');
  const seoPages = services.filter((s) => s.category !== 'web');
  /** A page of the site where it is now; none when it was removed. */
  const page = (name: string, route: string, note?: string) =>
    isRemoved(route, moves) ? [] : [line(name, moved(route, moves), note)];

  const sections = [
    `# ${brand}`,
    `> ${summary}`,
    [
      `${brand} has two parts: a free business directory where any real business can list itself, and paid SEO services (technical SEO, content, link building, local SEO, and AEO/GEO for AI search) and web development (WordPress, Next.js and ecommerce sites), delivered remotely to businesses worldwide.`,
      founder
        ? `It is run by ${founder.name}, ${founder.role}${founder.experience ? ` (${founder.experience})` : ''}.`
        : '',
    ]
      .filter(Boolean)
      .join(' '),
    [
      '## Key pages',
      ...page('About', '/about', 'who runs the business and how it works'),
      ...page('SEO services', '/seo-services', 'every service, grouped by type'),
      ...page('Web development', WEB_DEVELOPMENT_BASE, 'websites built for search'),
      ...page(
        'Pricing',
        '/pricing',
        'free business listing, and package prices for SEO, content, link building and websites',
      ),
      ...page('Free SEO audit', '/seo-audit'),
      ...page('Contact', '/contact'),
      ...page('Business directory', '/business-directory', 'search listed businesses'),
      ...page('Add a business (free)', '/add-business'),
    ].join('\n'),
    ['## SEO services', ...seoPages.map((s) => line(s.name, s.path, s.description))].join('\n'),
    [
      '## Web development services',
      ...webPages.map((s) => line(s.name, s.path, s.description)),
    ].join('\n'),
    [
      '## Free SEO tools',
      ...page('All free tools', TOOLS_BASE),
      ...shownTools(LIVE_TOOLS, moves).map((t) => line(t.name, toolHref(t), t.summary)),
    ].join('\n'),
    ...(projects.length > 0
      ? [
          [
            '## Completed projects',
            ...projects.map((p) => line(p.name, `/projects/${p.slug}`, p.summary)),
          ].join('\n'),
        ]
      : []),
    ...(posts.length > 0
      ? [
          [
            '## Guides',
            ...posts.map((p) => line(p.title, `/blog/${p.slug}`, p.standfirst ?? undefined)),
          ].join('\n'),
        ]
      : []),
  ];

  return new Response(`${sections.join('\n\n')}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
