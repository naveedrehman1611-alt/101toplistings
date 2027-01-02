import 'server-only';
import { createHash } from 'node:crypto';
import { check } from './action-flow';
import { FormError } from './form-data';
import { getPageContent } from './content/get';
import { sectionFor } from './content/registry';
import { defaultSection, readStoredSection } from './content/schema';
import { parsePage } from './custom-page';
import { SERVICES_BASE, spotOf, type HeaderSpot } from './nav-tree';
import { NO_MOVES } from './moves';
import type { Db } from './page-action';
import { menuRows } from './page-editor-data';
import type { ContentRow, SitePreview } from './render-scope';
import { isSeoRoute } from './seo';
import { TOOLS_BASE } from './free-tools';
import {
  NO_SEO,
  NO_SPOT,
  PLAIN_SETTINGS,
  lowerParts,
  type SiteData,
  type SiteSpec,
} from './site-edit';
import { arrange, isOwnOrder, parseLayout, storedLayout, type LayoutItem } from './site-layout';
import { navFrame } from './site-nav';
import { ownKeyword } from './site-keywords';
import { SITE_PAGES, sitePage } from './site-pages';
import { hasTop, sectionSwitch, siteParts } from './site-parts';
import {
  SETTINGS_COLUMNS,
  settingsFromRow,
  type SettingsRow,
  type SiteSettings,
} from './site-settings';

/**
 * Everything one page of the website keeps in the database, read as it is
 * stored: for the page editor, for the check that nobody saved it meanwhile, and
 * for the copy that "Original" goes back to.
 */

type Added = Omit<
  SiteSettings,
  'route' | 'path' | 'locked' | 'deleted_at' | 'redirect_to' | 'updated_at'
>;
type SeoRow = {
  title: string | null;
  description: string | null;
  robots: string | null;
  in_sitemap: boolean;
};
export type SiteState = {
  /** Null: the words of the code. */
  texts: Record<string, ContentRow | null>;
  seo: SeoRow | null;
  settings: Added | null;
  header: HeaderSpot;
};

export function siteSpec(route: string): SiteSpec | null {
  const page = sitePage(route);
  const parts = siteParts(route);
  if (!page || !parts.length) return null;
  return {
    route,
    name: page.name,
    parent: page.parent,
    fixed: page.fixed,
    hasTop: hasTop(route),
    hasHero: hasTop(route) && route !== '/',
    hasSeo: isSeoRoute(route),
    parts: parts.map((p) => ({
      key: p.key,
      label: p.label,
      ...(p.working ? { working: p.working } : {}),
      switch: sectionSwitch(p),
      texts: p.texts.flatMap((t) => {
        const spec = sectionOf(t.id);
        if (!spec) return [];
        const fields = t.fields
          ? Object.fromEntries(
              t.fields.flatMap((k) => (spec.fields[k] ? [[k, spec.fields[k]]] : [])),
            )
          : spec.fields;
        return [
          {
            id: t.id,
            label: spec.label,
            fields,
            hideable: spec.hideable !== false,
            ...(t.shared ? { shared: t.shared } : {}),
          },
        ];
      }),
    })),
  };
}

export function sectionOf(id: string) {
  const [page, section] = id.split('.');
  return sectionFor(page, section);
}
const textIds = (route: string) => [
  ...new Set(siteParts(route).flatMap((p) => p.texts.map((t) => t.id))),
];

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/** A heading kept in the older page sections, laid over the words of the code. */
const OLD_HEADERS: Record<
  string,
  { slug: string; id: string; to: (h: string, s: string | null) => Record<string, string> }
> = {
  '/business-directory': {
    slug: 'listings',
    id: 'business_directory.hero',
    to: (heading, s) => ({ heading, ...(s !== null ? { intro: s } : {}) }),
  },
  '/business-categories': {
    slug: 'categories',
    id: 'business_categories.hero',
    to: (heading, s) => ({ crumb: heading, heading, highlight: '', ...(s ? { intro: s } : {}) }),
  },
  '/blog': {
    slug: 'blog',
    id: 'blog.hero',
    to: (heading, s) => ({ heading, intro: s ?? '' }),
  },
  '/contact': {
    slug: 'contact',
    id: 'contact.hero',
    to: (breadcrumb, s) => ({ breadcrumb, ...(s ? { intro: s } : {}) }),
  },
  '/about': {
    slug: 'about',
    id: 'about.hero',
    to: (heading, s) => ({
      heading,
      heading_highlight: '',
      heading_after: '',
      ...(s ? { intro: s } : {}),
    }),
  },
  '/seo-services': {
    slug: 'services',
    id: 'seo_services.hero',
    to: (heading_start, s) => ({
      heading_start,
      heading_highlight: '',
      heading_end: '',
      ...(s !== null ? { intro: s } : {}),
    }),
  },
};

/** Links the header always has, with the name it gives them when no menu link does. */
export async function alwaysThere(): Promise<Map<string, string>> {
  const frame = navFrame(await getPageContent('site'), NO_MOVES);
  return new Map([
    ['/', frame.home],
    [SERVICES_BASE, frame.services],
    [TOOLS_BASE, frame.tools],
  ]);
}

export type SiteTables = {
  settings: Map<string, SiteSettings>;
  /** Every page's state, or one page's. */
  stateOf: (route: string) => SiteState;
  addressesOf: (route: string) => string[];
};

/** All that is saved about the pages of the website. The tables are small. */
export async function readTables(db: Db): Promise<SiteTables> {
  const [texts, seo, settings, menus, headers, always] = await Promise.all([
    db.from('site_content').select('key, data, is_enabled'),
    db
      .from('seo_meta')
      .select('route, title, description, robots, in_sitemap')
      .not('route', 'is', null),
    db.from('site_page_settings').select(SETTINGS_COLUMNS),
    menuRows(db),
    db
      .from('page_sections')
      .select('heading, subheading, pages!inner(slug)')
      .eq('section_key', 'header')
      .eq('is_enabled', true),
    alwaysThere(),
  ]);
  const rows = new Map(
    (check(texts) as { key: string; data: unknown; is_enabled: boolean }[]).map((r) => [r.key, r]),
  );
  const metas = new Map((check(seo) as (SeoRow & { route: string })[]).map((r) => [r.route, r]));
  const saved = new Map(
    (check(settings) as unknown as SettingsRow[]).map((r) => [r.route, settingsFromRow(r)]),
  );
  const old = new Map(
    (
      check(headers) as unknown as {
        heading: string | null;
        subheading: string | null;
        pages: { slug: string };
      }[]
    ).map((h) => [h.pages.slug, h]),
  );
  const addressesOf = (route: string) => [
    ...new Set([route, ...(saved.get(route)?.path ? [saved.get(route)!.path!] : [])]),
  ];

  const textOf = (route: string, id: string): ContentRow | null => {
    const row = rows.get(id);
    if (row) return { data: row.data, is_enabled: row.is_enabled };
    const from = OLD_HEADERS[route];
    const header = from?.id === id ? old.get(from.slug) : undefined;
    const spec = sectionOf(id);
    if (!from || !header?.heading || !spec) return null;
    return {
      data: { ...defaultSection(spec), ...from.to(header.heading, header.subheading) },
      is_enabled: true,
    };
  };

  return {
    settings: saved,
    addressesOf,
    stateOf(route) {
      const s = saved.get(route);
      const m = metas.get(route);
      const spot = spotOf(menus.header, addressesOf(route));
      const label = always.get(route);
      return {
        texts: Object.fromEntries(textIds(route).map((id) => [id, textOf(route, id)])),
        seo: m
          ? {
              title: m.title,
              description: m.description,
              robots: m.robots,
              in_sitemap: m.in_sitemap,
            }
          : null,
        settings: s
          ? {
              short_name: s.short_name,
              layout: s.layout,
              short_answer: s.short_answer,
              links: s.links,
              design: s.design,
              hero: s.hero,
              focus_keyword: s.focus_keyword,
              other_keywords: s.other_keywords,
              first_hand: s.first_hand,
              faq_schema: s.faq_schema,
            }
          : null,
        header:
          spot.place === 'none' && label !== undefined ? { place: 'own', under: '', label } : spot,
      };
    },
  };
}

/** Two states with one mark are the same. */
export const stampOf = (state: SiteState, path: string) =>
  createHash('sha256')
    .update(JSON.stringify([path, state]))
    .digest('base64url')
    .slice(0, 24);

const lastPart = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** What a page has while nobody changed its settings. */
export const plainSettings = (route: string) => ({
  ...PLAIN_SETTINGS,
  focus_keyword: ownKeyword(route),
});

/** The state in the form the editor works on: every text whole, every part in its place. */
export function siteData(spec: SiteSpec, state: SiteState, path: string): SiteData {
  const s = state.settings;
  return {
    texts: Object.fromEntries(
      textIds(spec.route).flatMap((id) => {
        const section = sectionOf(id);
        if (!section) return [];
        const row = state.texts[id];
        return [
          [
            id,
            {
              data: readStoredSection(section, row?.data),
              on: section.hideable === false || (row?.is_enabled ?? true),
            },
          ],
        ];
      }),
    ),
    parts: arrange(
      lowerParts(spec).map((p) => p.key),
      s?.layout ?? null,
    ),
    slug: lastPart(path),
    ...(s
      ? {
          short_name: s.short_name,
          short_answer: s.short_answer,
          links: s.links,
          design: s.design ?? PLAIN_SETTINGS.design,
          hero: s.hero,
          focus_keyword: s.focus_keyword ?? ownKeyword(spec.route),
          other_keywords: s.other_keywords,
          first_hand: s.first_hand,
          faq_schema: s.faq_schema,
        }
      : plainSettings(spec.route)),
    seo: state.seo
      ? {
          title: state.seo.title ?? '',
          description: state.seo.description ?? '',
          noindex: Boolean(state.seo.robots?.includes('noindex')),
          in_sitemap: state.seo.in_sitemap,
        }
      : NO_SEO,
    header: state.header,
  };
}

const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** What the editor sent, rebuilt from known fields only. The texts are checked apart, on a save. */
export function parseSiteData(spec: SiteSpec, input: unknown): SiteData {
  const i = record(input);
  const given = record(i.texts);
  const seo = record(i.seo);
  const header = record(i.header);
  const page = parsePage(i);
  const place = header.place === 'own' || header.place === 'link' ? header.place : 'none';
  return {
    texts: Object.fromEntries(
      textIds(spec.route).flatMap((id) => {
        const section = sectionOf(id);
        const t = record(given[id]);
        return section
          ? [
              [
                id,
                {
                  data: readStoredSection(section, t.data),
                  on: section.hideable === false || t.on !== false,
                },
              ],
            ]
          : [];
      }),
    ),
    parts: arrange(
      lowerParts(spec).map((p) => p.key),
      parseLayout(i.parts),
    ),
    slug: str(i.slug, 200),
    short_name: str(i.short_name, 60).replace(/\s+/g, ' '),
    short_answer: page.short_answer,
    links: page.links,
    // Only what a page of the website can change; its width and background are its own.
    design: { ...page.design, width: 'wide', byline: false },
    hero: spec.hasHero ? page.hero : PLAIN_SETTINGS.hero,
    focus_keyword: page.focus_keyword,
    other_keywords: page.other_keywords,
    first_hand: page.first_hand,
    faq_schema: page.faq_schema,
    seo: spec.hasSeo
      ? {
          title: str(seo.title, 200),
          description: str(seo.description, 400),
          noindex: seo.noindex === true,
          in_sitemap: seo.in_sitemap !== false,
        }
      : NO_SEO,
    header:
      place === 'none'
        ? NO_SPOT
        : {
            place,
            under: place === 'link' ? str(header.under, 300) : '',
            label: str(header.label, 60).replace(/\s+/g, ' '),
          },
  };
}

/** A copy from custom_page_versions, whatever a later version of the code finds in it. */
export function readState(raw: unknown): SiteState {
  const o = record(raw);
  const s = o.settings ? record(o.settings) : null;
  const page = s ? parsePage(s) : null;
  const seo = o.seo ? record(o.seo) : null;
  const header = record(o.header);
  const orNull = (v: unknown) => (typeof v === 'string' ? v : null);
  return {
    texts: Object.fromEntries(
      Object.entries(record(o.texts)).map(([id, t]) => [
        id,
        t ? { data: record(t).data, is_enabled: record(t).is_enabled !== false } : null,
      ]),
    ),
    seo: seo && {
      title: orNull(seo.title),
      description: orNull(seo.description),
      robots: orNull(seo.robots),
      in_sitemap: seo.in_sitemap !== false,
    },
    settings:
      s && page
        ? {
            short_name: str(s.short_name, 60),
            layout: parseLayout(s.layout),
            short_answer: page.short_answer,
            links: page.links,
            design: s.design ? page.design : null,
            hero: page.hero,
            focus_keyword: typeof s.focus_keyword === 'string' ? page.focus_keyword : null,
            other_keywords: page.other_keywords,
            first_hand: page.first_hand,
            faq_schema: page.faq_schema,
          }
        : null,
    header: {
      place: header.place === 'own' || header.place === 'link' ? header.place : 'none',
      under: str(header.under, 300),
      label: str(header.label, 60),
    },
  };
}

/** The page's own order needs no row; anything else is kept whole. */
export function layoutToStore(spec: SiteSpec, parts: LayoutItem[]) {
  const keys = lowerParts(spec).map((p) => p.key);
  return isOwnOrder(keys, parts) ? null : storedLayout(parts);
}

/** For a render of the page with words and settings nobody has saved. */
export function previewOf(
  route: string,
  data: SiteData,
  keep: Pick<SiteSettings, 'path' | 'locked'> | null,
): SitePreview {
  return {
    route,
    rows: new Map(
      Object.entries(data.texts).map(([id, t]) => [id, { data: t.data, is_enabled: t.on }]),
    ),
    settings: {
      route,
      path: keep?.path ?? null,
      short_name: data.short_name,
      layout: data.parts,
      short_answer: data.short_answer,
      links: data.links,
      design: data.design,
      hero: data.hero,
      focus_keyword: data.focus_keyword,
      other_keywords: data.other_keywords,
      first_hand: data.first_hand,
      faq_schema: data.faq_schema,
      locked: keep?.locked ?? false,
      deleted_at: null,
      redirect_to: null,
      updated_at: '',
    },
    marked: true,
  };
}

// ---------------------------------------------------------------------------
// Originals
// ---------------------------------------------------------------------------

const UNIQUE = '23505';

/**
 * Keeps every page of the website as it is now, once: before anything of it can
 * be changed after the page manager came. "Original" goes back to that copy.
 */
export async function keepOriginals(db: Db): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const kept = new Set(
      (
        check(await db.from('custom_page_versions').select('route').eq('is_original', true)) as {
          route: string;
        }[]
      ).map((r) => r.route),
    );
    const missing = SITE_PAGES.filter((p) => !kept.has(p.route) && siteParts(p.route).length);
    if (!missing.length) return;
    const { stateOf } = await readTables(db);
    const { error } = await db
      .from('custom_page_versions')
      .insert(missing.map((p) => ({ route: p.route, is_original: true, data: stateOf(p.route) })));
    if (!error) return;
    // Someone else kept them at the same moment.
    if (error.code !== UNIQUE) throw error;
  }
  throw new FormError('The website’s pages are being saved by someone else. Try again.');
}

/** The kept copies, by route. */
export async function readOriginals(db: Db, route?: string): Promise<Map<string, SiteState>> {
  let query = db.from('custom_page_versions').select('route, data').eq('is_original', true);
  if (route) query = query.eq('route', route);
  return new Map(
    (check(await query) as { route: string; data: unknown }[]).map((r) => [
      r.route,
      readState(r.data),
    ]),
  );
}

/** The page nobody may change now, when a text or a title belongs to it. */
export async function refuseLocked(db: Db, route: string | null): Promise<void> {
  if (!route) return;
  const row = check(
    await db
      .from('site_page_settings')
      .select('locked, short_name')
      .eq('route', route)
      .maybeSingle(),
  ) as { locked: boolean; short_name: string | null } | null;
  if (row?.locked) {
    throw new FormError(
      `“${row.short_name || sitePage(route)?.name || route}” is locked. Unlock it in Admin → Pages first.`,
    );
  }
}
