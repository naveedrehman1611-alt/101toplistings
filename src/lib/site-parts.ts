import { FREE_TOOLS, LIVE_TOOLS, TOOLS_BASE, cardKey, toolHref } from './free-tools';
import { CONTENT_PAGES, sectionFor, type PageId } from './content/registry';
import { serviceKey } from './content/pages/services';
import { POLICIES } from './policy-pages';
import { SERVICE_PAGES, WEB_DEVELOPMENT_BASE, type ServicePage } from './service-pages';
import { SITE_PAGES } from './site-pages';

/**
 * What each page of the website is made of, from top to bottom: its parts and
 * the texts (sections of Admin → Content) each part shows. The page draws its
 * parts by these keys, the page manager lists them, and links laid on words
 * look for them here. The first part is the top of the page and stays first.
 */
export type PartText = {
  /** "page.section" in site_content. */
  id: string;
  /** Only these fields of the section, when other parts show the rest. */
  fields?: readonly string[];
  /** Where else the same words show, in words for the admin. */
  shared?: string;
};

export type SitePart = {
  key: string;
  label: string;
  texts: PartText[];
  /** The website's own work happens in it: what that is, in words for the admin. */
  working?: string;
};

type Opts = { working?: string; label?: string };

const label = (id: string) => {
  const [page, section] = id.split('.');
  return sectionFor(page, section)?.label ?? section;
};

/** A part with a section of its own. */
const own = (page: PageId, section: string, opts: Opts = {}): SitePart => ({
  key: section,
  label: opts.label ?? label(`${page}.${section}`),
  texts: [{ id: `${page}.${section}` }],
  ...(opts.working ? { working: opts.working } : {}),
});

const ALL_SERVICES = 'all service pages';
const ALL_TOOLS = 'every list of the free tools';

/** Services with prices in Admin → Content → Service prices. */
const hasPrices = (slug: string) => Object.hasOwn(CONTENT_PAGES.service_pricing.sections, slug);

/** A service's price cards on the Pricing page. The part's key is the service's slug. */
const priceCards = (slug: string): SitePart => ({
  key: slug,
  label: `Prices: ${label(`service_pricing.${slug}`)}`,
  texts: [{ id: `service_pricing.${slug}`, shared: 'its service page and its order pages' }],
  working: 'Each card leads to its order page.',
});

function serviceParts(s: ServicePage): SitePart[] {
  const mine = (...fields: string[]): PartText => ({ id: `service.${serviceKey(s.slug)}`, fields });
  const shared = (section: string): PartText => ({
    id: `service_template.${section}`,
    shared: ALL_SERVICES,
  });
  const web = s.category === 'web';
  const extra: SitePart[] =
    s.path === '/digital-marketing'
      ? [own('digital_marketing', 'sub_services')]
      : s.path === WEB_DEVELOPMENT_BASE
        ? [own('web_development', 'sub_services'), own('web_development', 'technologies')]
        : [];
  return [
    {
      key: 'hero',
      label: 'Top of the page',
      texts: [mine('h1', 'intro', 'tag', 'cta'), shared('hero')],
    },
    { key: 'included', label: 'What is included', texts: [mine('includes'), shared('included')] },
    ...extra,
    ...(hasPrices(s.slug)
      ? [
          {
            key: 'prices',
            label: 'Prices',
            texts: [
              {
                id: `service_pricing.${s.slug}`,
                shared: 'the Pricing page and the order pages',
              },
              {
                id: 'service_template.prices',
                fields: [
                  'ticks',
                  'recommended',
                  'terms_heading',
                  'help_heading',
                  'help_body',
                  'help_button',
                ],
                shared: 'the Pricing page and every service page with prices',
              },
            ],
            working: 'Each card leads to its order page.',
          },
        ]
      : []),
    ...(s.path === WEB_DEVELOPMENT_BASE
      ? [
          {
            key: 'projects',
            label: 'Projects',
            texts: [shared('projects')],
            working: 'The projects come from Admin → Projects.',
          },
        ]
      : []),
    { key: 'steps', label: 'Steps', texts: [mine('steps'), shared('steps')] },
    { key: 'faq', label: 'Questions', texts: [mine('faq'), shared('faq')] },
    { key: 'related', label: 'Related services', texts: [shared('related')] },
    { key: 'guides', label: 'Guides', texts: [mine('guides'), shared('guides')] },
    {
      key: 'cta',
      label: 'Green band at the end',
      texts: [shared(web ? 'web_cta' : 'cta')],
    },
  ];
}

const FORM = 'The form is sent and saved by the website.';

const MAIN: Record<string, SitePart[]> = {
  '/': [
    own('home', 'hero'),
    own('home', 'stats', { working: 'The figures are counted by the website.' }),
    own('home', 'top_rated', { working: 'A live list of businesses.' }),
    own('home', 'countries', { working: 'Counted by the website.' }),
    own('home', 'story'),
    own('home', 'why_choose'),
    own('home', 'cities', { working: 'Counted by the website.' }),
    own('home', 'services'),
    own('home', 'how_it_works'),
    own('home', 'grow_visibility'),
    own('home', 'helping_customers'),
    own('home', 'cta_banner'),
    own('home', 'testimonials', { working: 'They come from Admin → Testimonials.' }),
    own('home', 'faq'),
    own('home', 'final_cta'),
  ],
  '/about': [
    own('about', 'hero'),
    own('about', 'positioning'),
    {
      key: 'story',
      label: 'Story and values',
      texts: [{ id: 'about.story' }, { id: 'about.values' }],
    },
    own('about', 'founder'),
    own('about', 'team'),
    own('about', 'projects', { working: 'The projects come from Admin → Projects.' }),
    own('about', 'testimonials', { working: 'They come from Admin → Testimonials.' }),
    own('about', 'why'),
    own('about', 'approach'),
    own('about', 'cta'),
  ],
  '/seo-services': [
    own('seo_services', 'hero'),
    own('seo_services', 'groups', { working: 'The cards are the service pages.' }),
    own('seo_services', 'industries', { working: 'The cards are the service pages.' }),
    {
      key: 'projects',
      label: 'Projects',
      texts: [{ id: 'service_template.projects', shared: ALL_SERVICES }],
      working: 'The projects come from Admin → Projects.',
    },
    own('seo_services', 'cta'),
  ],
  '/seo-audit': [
    own('seo_audit', 'hero'),
    own('seo_audit', 'quick_check'),
    own('seo_audit', 'covers'),
    own('seo_audit', 'form', { working: FORM }),
  ],
  '/add-business': [
    own('add_business', 'hero'),
    own('add_business', 'why'),
    own('add_business', 'good_listing'),
    own('add_business', 'review'),
  ],
  '/claim-business': [
    own('claim_business', 'hero'),
    own('claim_business', 'find', { working: 'The search is run by the website.' }),
    own('claim_business', 'steps'),
    own('claim_business', 'cta'),
  ],
  '/featured-businesses': [
    own('featured_businesses', 'hero'),
    own('featured_businesses', 'listings', { working: 'A live list of businesses.' }),
  ],
  '/pricing': [
    {
      key: 'hero',
      label: 'Top of the page',
      texts: [
        { id: 'pricing.hero' },
        {
          id: 'service_template.prices',
          fields: ['ticks', 'recommended', 'terms_heading', 'more'],
          shared: 'every service page with prices',
        },
      ],
    },
    own('pricing', 'plans'),
    ...['digital-marketing', 'content-marketing', 'link-building'].map(priceCards),
    own('pricing', 'other'),
    ...['web-development', 'wordpress-development'].map(priceCards),
    own('pricing', 'factors'),
  ],
  [TOOLS_BASE]: [
    own('free_tools', 'hero'),
    {
      key: 'tools',
      label: 'The tools',
      texts: [
        { id: 'free_tools.tools' },
        ...FREE_TOOLS.map((t) => ({ id: `free_tools.${cardKey(t.slug)}`, shared: ALL_TOOLS })),
      ],
      working: 'The cards are the pages of the tools.',
    },
    own('free_tools', 'why'),
    own('free_tools', 'cta'),
  ],
  '/blog': [
    own('blog', 'hero'),
    own('blog', 'posts', { working: 'A live list of the blog posts.' }),
  ],
  '/projects': [
    own('projects', 'hero'),
    {
      key: 'list',
      label: 'The projects',
      texts: [{ id: 'projects.labels', shared: 'every page with projects' }],
      working: 'The projects come from Admin → Projects.',
    },
    own('projects', 'cta'),
  ],
  '/contact': [
    own('contact', 'hero'),
    {
      key: 'form',
      label: 'Contact form and contact details',
      texts: [{ id: 'contact.form' }, { id: 'contact.info' }, { id: 'contact.help' }],
      working: FORM,
    },
  ],
  '/business-directory': [
    own('business_directory', 'hero'),
    {
      key: 'results',
      label: 'Search, filters and listings',
      texts: [
        { id: 'business_directory.own_business' },
        { id: 'business_directory.empty' },
        ...['filters', 'results', 'cards'].map((s) => ({
          id: `directory_shared.${s}`,
          shared: 'the category, city and search pages',
        })),
      ],
      working: 'A live list of businesses.',
    },
    own('business_directory', 'summary', { working: 'Counted by the website.' }),
    own('business_directory', 'about'),
    own('business_directory', 'faq'),
    own('business_directory', 'cta'),
  ],
  '/business-categories': [
    own('business_categories', 'hero'),
    {
      key: 'categories',
      label: 'The categories',
      texts: [],
      working: 'The categories come from Admin → Categories.',
    },
  ],
  '/locations': [
    own('locations', 'hero'),
    {
      key: 'countries',
      label: 'Countries and cities',
      texts: [{ id: 'locations.countries' }, { id: 'locations.empty' }],
      working: 'The places come from Admin → Locations.',
    },
  ],
  '/login': [{ ...own('auth', 'login'), key: 'form', working: 'The form signs people in.' }],
  '/register': [{ ...own('auth', 'register'), key: 'form', working: 'The form makes an account.' }],
};

const CLUSTERS: Record<string, string> = {
  '/blog/business-directory': 'business_directory',
  '/blog/seo': 'seo',
  '/blog/digital-marketing': 'digital_marketing',
};

const TOOL_PAGES = new Map(
  LIVE_TOOLS.flatMap((t) => {
    const path = toolHref(t);
    const id = (Object.keys(CONTENT_PAGES) as PageId[]).find(
      (p) => p.startsWith('tool_') && CONTENT_PAGES[p].path === path,
    );
    return id ? [[path, id] as const] : [];
  }),
);

function parts(route: string): SitePart[] {
  if (MAIN[route]) return MAIN[route];
  const service = SERVICE_PAGES.find((s) => s.path === route);
  if (service) return serviceParts(service);
  const tool = TOOL_PAGES.get(route);
  if (tool) {
    const slug = route.slice(TOOLS_BASE.length + 1);
    return [
      {
        ...own(tool, 'hero'),
        texts: [{ id: `${tool}.hero` }, { id: `free_tools.${cardKey(slug)}`, shared: ALL_TOOLS }],
      },
      own(tool, 'tool', { label: 'The tool', working: 'The tool itself.' }),
      own(tool, 'steps'),
      own(tool, 'guide'),
      own(tool, 'faq'),
      own(tool, 'related'),
    ];
  }
  const policy = POLICIES.find((p) => p.path === route);
  if (policy) {
    return [{ ...own(policy.id, 'header'), key: 'hero' }, own(policy.id, 'policy')];
  }
  const cluster = CLUSTERS[route];
  if (cluster) {
    const id = `blog_clusters.${cluster}`;
    const shared = { id: 'blog_clusters.shared', shared: 'the three guide pages' };
    return [
      {
        key: 'hero',
        label: 'Top of the page',
        texts: [{ id, fields: ['name', 'heading', 'intro'] }],
      },
      { key: 'posts', label: 'The guides', texts: [shared], working: 'A live list of blog posts.' },
      { key: 'links', label: 'Links to services', texts: [{ id, fields: ['links'] }] },
      { key: 'cta', label: 'Button at the end', texts: [{ id, fields: ['cta'] }] },
    ];
  }
  return [];
}

const cache = new Map<string, SitePart[]>();
export function siteParts(route: string): SitePart[] {
  const hit = cache.get(route);
  if (hit) return hit;
  const made = parts(route);
  cache.set(route, made);
  return made;
}

/** Pages without a top band: they have no hero picture, and any part may come first. */
export const hasTop = (route: string) => route !== '/login' && route !== '/register';

/** The part whose own section keeps whether it shows, so that both admin screens agree. */
export function sectionSwitch(part: SitePart): string | null {
  const mine = part.texts.filter((t) => !t.shared);
  const only = part.texts.length === 1 && mine.length === 1 && !mine[0].fields ? mine[0].id : null;
  if (!only) return null;
  const [page, section] = only.split('.');
  return sectionFor(page, section)?.hideable === false ? null : only;
}

let owners: Map<string, string> | null = null;
/** The one page of the website a text belongs to; none for words several pages share. */
export function pageOfText(id: string): string | null {
  owners ??= new Map(
    SITE_PAGES.flatMap(({ route }) =>
      siteParts(route).flatMap((p) =>
        p.texts.flatMap((t) => (t.shared ? [] : [[t.id, route] as const])),
      ),
    ),
  );
  return owners.get(id) ?? null;
}
