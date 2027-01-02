import type { Block } from './blog-content';
import type { Field, Fields, StoredImage } from './content/schema';
import {
  NO_HERO,
  SITE_DESIGN,
  type PageDesign,
  type PageHeroSettings,
  type PageLink,
  type ShortAnswer,
} from './custom-page';
import type { HeaderSpot } from './nav-tree';
import { isAdded, type LayoutItem } from './site-layout';
import { sitePage } from './site-pages';

/**
 * A page of the website as the page manager edits it: every text it shows and
 * everything Admin → Pages adds to it, in one object. Pure, so the editor, the
 * preview and the save read it in one way.
 */

export type SiteText = { data: Record<string, unknown>; on: boolean };

export type SiteSeo = {
  title: string;
  description: string;
  noindex: boolean;
  in_sitemap: boolean;
};

export type SiteData = {
  /** By "page.section". */
  texts: Record<string, SiteText>;
  /** Every part below the top, hidden and removed ones too, in their order. */
  parts: LayoutItem[];
  /** The last part of its address; not used on a page whose address is fixed. */
  slug: string;
  short_name: string;
  short_answer: ShortAnswer;
  links: PageLink[];
  design: PageDesign;
  hero: PageHeroSettings;
  focus_keyword: string;
  other_keywords: string[];
  first_hand: boolean;
  faq_schema: boolean;
  seo: SiteSeo;
  header: HeaderSpot;
};

/** What the editor needs to know of a page: its parts and the fields of each. Plain data. */
export type SpecText = {
  id: string;
  label: string;
  fields: Fields;
  /** Where else the same words show. */
  shared?: string;
  /** It has a "show" switch of its own. */
  hideable: boolean;
};
export type SpecPart = {
  key: string;
  label: string;
  working?: string;
  texts: SpecText[];
  /** The text whose switch shows and hides the whole part, so that both admin screens agree. */
  switch: string | null;
};
export type SiteSpec = {
  route: string;
  name: string;
  parent: string | null;
  fixed: boolean;
  /** The first part is the top of the page and stays first. */
  hasTop: boolean;
  /** Its top can carry a picture chosen here. */
  hasHero: boolean;
  /** Its title and description for Google can be changed. */
  hasSeo: boolean;
  parts: SpecPart[];
};

export const NO_SEO: SiteSeo = { title: '', description: '', noindex: false, in_sitemap: true };
export const NO_SPOT: HeaderSpot = { place: 'none', under: '', label: '' };

/** The settings of a page nobody has changed; its keyword comes from site-keywords.ts. */
export const PLAIN_SETTINGS = {
  short_name: '',
  short_answer: { question: '', answer: '' },
  links: [] as PageLink[],
  design: SITE_DESIGN,
  hero: NO_HERO,
  other_keywords: [] as string[],
  first_hand: false,
  faq_schema: true,
};

/** Equal as data, whatever the order of the keys. */
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  for (const k of keys) if (!same(x[k], y[k])) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------

/** The page's parts below its top. */
export const lowerParts = (spec: SiteSpec) => spec.parts.slice(spec.hasTop ? 1 : 0);

export function isHidden(spec: SiteSpec, data: SiteData, item: LayoutItem): boolean {
  const part = spec.parts.find((p) => p.key === item.key);
  return item.hidden || Boolean(part?.switch && data.texts[part.switch]?.on === false);
}

/** The data with one part shown, hidden or put away. */
export function setPart(
  spec: SiteSpec,
  data: SiteData,
  key: string,
  to: 'show' | 'hide' | 'remove',
): SiteData {
  const id = spec.parts.find((p) => p.key === key)?.switch;
  const parts = data.parts.map((i): LayoutItem =>
    i.key === key
      ? {
          key: i.key,
          // A part with a switch of its own keeps it there.
          hidden: to !== 'show' && !id,
          ...(to === 'remove' ? { removed: true } : {}),
          content: i.content,
        }
      : i,
  );
  const text = id ? data.texts[id] : undefined;
  return {
    ...data,
    parts,
    ...(id && text ? { texts: { ...data.texts, [id]: { ...text, on: to === 'show' } } } : {}),
  };
}

// ---------------------------------------------------------------------------
// What changed since the page manager came
// ---------------------------------------------------------------------------

export type Change = {
  key: string;
  label: string;
  before: string;
  after: string;
  /** A part made here, counted apart. */
  added?: boolean;
  tab: 'content' | 'faqs' | 'links' | 'design' | 'menu' | 'seo';
  /** The part it is in, or the field. */
  at?: string;
};

const NOTHING = 'empty';
const cut = (t: string) => (t.length > 220 ? `${t.slice(0, 217)}…` : t);

/** A field's value in words. */
export function inWords(field: Field, value: unknown): string {
  switch (field.kind) {
    case 'text':
    case 'textarea':
      return cut(String(value ?? '').trim()) || NOTHING;
    case 'boolean':
      return value ? 'on' : 'off';
    case 'icon':
      return String(value).replace(/_/g, ' ');
    case 'choice':
      return field.options.find((o) => o.value === value)?.label ?? String(value);
    case 'link': {
      const l = value as { label: string; href: string };
      return l?.label || l?.href ? cut(`${l.label} → ${l.href || 'no address'}`) : NOTHING;
    }
    case 'image': {
      const i = value as StoredImage;
      return i?.media_id ? 'your own picture' : 'the first picture';
    }
    case 'list': {
      const items = (value as Record<string, unknown>[]) ?? [];
      const first = Object.entries(field.item).find(([, f]) => f.kind === 'text')?.[0];
      const names = first ? items.map((i) => String(i[first] ?? '')).filter(Boolean) : [];
      return cut(
        `${items.length} ${field.noun}${items.length === 1 ? '' : 's'}${names.length ? `: ${names.join('; ')}` : ''}`,
      );
    }
  }
}

const HEADER = (h: HeaderSpot) =>
  h.place === 'none'
    ? 'not in the header'
    : `“${h.label}”${h.under ? `, under ${sitePage(h.under)?.name ?? h.under}` : ''}`;
const FONTS = (d: PageDesign) =>
  d.fonts ? `${d.fonts.heading} and ${d.fonts.text}` : 'the website’s font';
const COLOURS = (d: PageDesign) =>
  d.colours ? `${d.colours.button} and ${d.colours.top}` : 'the website’s colours';
const HERO = (h: PageHeroSettings) =>
  h.image && h.place !== 'none' ? h.alt || h.image.path.split('/').pop()! : 'no picture';
const list = (items: string[]) => cut(items.join(', ')) || NOTHING;

/** The parts of the settings that are changed and put back as one thing. */
const SETTINGS: {
  key: string;
  label: string;
  tab: Change['tab'];
  at?: string;
  get: (d: SiteData) => unknown;
  say: (d: SiteData) => string;
  put: (d: SiteData, from: SiteData) => SiteData;
}[] = [
  {
    key: 'short_name',
    label: 'Name in breadcrumbs, menus and cards',
    tab: 'content',
    at: 'short_name',
    get: (d) => d.short_name,
    say: (d) => d.short_name || 'the page’s own',
    put: (d, o) => ({ ...d, short_name: o.short_name }),
  },
  {
    key: 'short_answer',
    label: 'Short answer at the top',
    tab: 'faqs',
    at: 'question',
    get: (d) => d.short_answer,
    say: (d) =>
      cut([d.short_answer.question, d.short_answer.answer].filter(Boolean).join(' ')) || NOTHING,
    put: (d, o) => ({ ...d, short_answer: o.short_answer }),
  },
  {
    key: 'faq_schema',
    label: 'FAQ schema',
    tab: 'seo',
    get: (d) => d.faq_schema,
    say: (d) => (d.faq_schema ? 'on' : 'off'),
    put: (d, o) => ({ ...d, faq_schema: o.faq_schema }),
  },
  {
    key: 'links',
    label: 'Interlinks',
    tab: 'links',
    get: (d) => d.links,
    say: (d) => list(d.links.map((l) => l.text)),
    put: (d, o) => ({ ...d, links: o.links }),
  },
  {
    key: 'hero',
    label: 'Hero image',
    tab: 'content',
    at: 'hero',
    get: (d) => d.hero,
    say: (d) => HERO(d.hero),
    put: (d, o) => ({ ...d, hero: o.hero }),
  },
  {
    key: 'fonts',
    label: 'Font',
    tab: 'design',
    get: (d) => d.design.fonts,
    say: (d) => FONTS(d.design),
    put: (d, o) => ({ ...d, design: { ...d.design, fonts: o.design.fonts } }),
  },
  {
    key: 'colours',
    label: 'Colours',
    tab: 'design',
    get: (d) => d.design.colours,
    say: (d) => COLOURS(d.design),
    put: (d, o) => ({ ...d, design: { ...d.design, colours: o.design.colours } }),
  },
  ...(
    [
      ['crumbs', 'Breadcrumbs', 'design'],
      ['menu', 'Website menu on this page', 'menu'],
      ['footer', 'Website footer on this page', 'menu'],
    ] as const
  ).map(([k, label, tab]) => ({
    key: k,
    label,
    tab,
    get: (d: SiteData) => d.design[k],
    say: (d: SiteData) => (d.design[k] ? 'shown' : 'hidden'),
    put: (d: SiteData, o: SiteData) => ({ ...d, design: { ...d.design, [k]: o.design[k] } }),
  })),
  {
    key: 'header',
    label: 'Link in the header',
    tab: 'menu',
    at: 'header_place',
    get: (d) => d.header,
    say: (d) => HEADER(d.header),
    put: (d, o) => ({ ...d, header: o.header }),
  },
  ...(
    [
      ['title', 'Meta title', (s: SiteSeo) => cut(s.title) || 'the page’s own'],
      ['description', 'Meta description', (s: SiteSeo) => cut(s.description) || 'the page’s own'],
      ['noindex', 'Shown in Google', (s: SiteSeo) => (s.noindex ? 'no' : 'yes')],
      ['in_sitemap', 'In the sitemap', (s: SiteSeo) => (s.in_sitemap ? 'yes' : 'no')],
    ] as const
  ).map(([k, label, say]) => ({
    key: `seo.${k}`,
    label,
    tab: 'seo' as const,
    at: `seo_${k}`,
    get: (d: SiteData) => d.seo[k],
    say: (d: SiteData) => say(d.seo),
    put: (d: SiteData, o: SiteData) => ({ ...d, seo: { ...d.seo, [k]: o.seo[k] } }),
  })),
  {
    key: 'keywords',
    label: 'Keywords',
    tab: 'seo',
    get: (d) => [d.focus_keyword, d.other_keywords, d.first_hand],
    say: (d) => list([d.focus_keyword, ...d.other_keywords].filter(Boolean)),
    put: (d, o) => ({
      ...d,
      focus_keyword: o.focus_keyword,
      other_keywords: o.other_keywords,
      first_hand: o.first_hand,
    }),
  },
];

/** The order of the page's own parts, without the ones made here. */
const ownOrder = (d: SiteData) => d.parts.filter((i) => !i.content).map((i) => i.key);

const firstWords = (b: Block): string => {
  const a = b.attrs ?? {};
  const own = String(a.heading || a.label || a.alt || '');
  return own || (b.type === 'text' ? (b.text ?? '') : (b.content ?? []).map(firstWords).join(' '));
};
export const partWords = (i: LayoutItem) =>
  (i.content?.content ?? [])
    .map((b) => firstWords(b).trim())
    .find(Boolean)
    ?.slice(0, 80) ?? 'New part';

/** Everything of the page that is not as it was the day the page manager came. */
export function changesOf(spec: SiteSpec, original: SiteData, now: SiteData): Change[] {
  const out: Change[] = [];
  const nameOf = (key: string) => spec.parts.find((p) => p.key === key)?.label ?? key;
  for (const part of spec.parts) {
    for (const t of part.texts) {
      const [was, is] = [original.texts[t.id], now.texts[t.id]];
      if (!was || !is) continue;
      for (const [k, field] of Object.entries(t.fields)) {
        if (same(was.data[k], is.data[k])) continue;
        const [before, after] = [inWords(field, was.data[k]), inWords(field, is.data[k])];
        out.push({
          key: `text:${t.id}:${k}`,
          label: `${part.label}: ${field.label}`,
          before,
          after: before === after ? `${after} (changed inside)` : after,
          tab: 'content',
          at: part.key,
        });
      }
      if (was.on !== is.on && t.hideable && part.switch !== t.id) {
        out.push({
          key: `on:${t.id}`,
          label: `${part.label}: ${t.label}`,
          before: was.on ? 'shown' : 'hidden',
          after: is.on ? 'shown' : 'hidden',
          tab: 'content',
          at: part.key,
        });
      }
    }
  }
  for (const item of now.parts) {
    if (item.content) {
      const old = original.parts.find((i) => i.key === item.key);
      // One that was put away again is not on the page, so it is no change of it.
      if (item.removed || (old && same(old, item))) continue;
      out.push({
        key: `new:${item.key}`,
        label: 'New part',
        before: 'not there',
        after: `${partWords(item)}${item.hidden ? ' (hidden)' : ''}`,
        added: true,
        tab: 'content',
        at: item.key,
      });
      continue;
    }
    const old = original.parts.find((i) => i.key === item.key) ?? {
      key: item.key,
      hidden: false,
      content: null,
    };
    const [was, is] = [isHidden(spec, original, old), isHidden(spec, now, item)];
    if (was !== is) {
      out.push({
        key: `hide:${item.key}`,
        label: nameOf(item.key),
        before: was ? 'hidden' : 'shown',
        after: is ? (item.removed ? 'removed' : 'hidden') : 'shown',
        tab: 'content',
        at: item.key,
      });
    }
  }
  if (!same(ownOrder(original), ownOrder(now))) {
    out.push({
      key: 'order',
      label: 'Order of the parts',
      before: list(ownOrder(original).map(nameOf)),
      after: list(ownOrder(now).map(nameOf)),
      tab: 'content',
      at: 'parts',
    });
  }
  for (const s of SETTINGS) {
    if (same(s.get(original), s.get(now))) continue;
    out.push({
      key: s.key,
      label: s.label,
      before: s.say(original),
      after: s.say(now),
      tab: s.tab,
      at: s.at,
    });
  }
  if (!spec.fixed && original.slug !== now.slug) {
    out.push({
      key: 'slug',
      label: 'Address',
      before: original.slug,
      after: now.slug,
      tab: 'content',
      at: 'slug',
    });
  }
  return out;
}

/** One change taken back. */
export function putBack(spec: SiteSpec, original: SiteData, now: SiteData, key: string): SiteData {
  const [kind, id, field] = key.split(':');
  if (kind === 'text') {
    const text = now.texts[id];
    return {
      ...now,
      texts: {
        ...now.texts,
        [id]: { ...text, data: { ...text.data, [field]: original.texts[id].data[field] } },
      },
    };
  }
  if (kind === 'on') {
    return {
      ...now,
      texts: { ...now.texts, [id]: { ...now.texts[id], on: original.texts[id].on } },
    };
  }
  if (kind === 'new') return { ...now, parts: now.parts.filter((i) => i.key !== id) };
  if (kind === 'hide') {
    const old = original.parts.find((i) => i.key === id);
    return setPart(spec, now, id, old && isHidden(spec, original, old) ? 'hide' : 'show');
  }
  if (kind === 'order') return { ...now, parts: inFirstOrder(original, now.parts) };
  if (kind === 'slug') return { ...now, slug: original.slug };
  return SETTINGS.find((s) => s.key === key)?.put(now, original) ?? now;
}

/** The page's own parts in their first order; one made here stays after the part it follows. */
function inFirstOrder(original: SiteData, parts: LayoutItem[]): LayoutItem[] {
  const own = original.parts.flatMap((o) => parts.find((i) => i.key === o.key && !i.content) ?? []);
  const out = [...own];
  parts.forEach((item, n) => {
    if (!item.content) return;
    const before = out.findIndex((i) => i.key === parts[n - 1]?.key);
    out.splice(before + 1, 0, item);
  });
  return out;
}

/** Texts of the page that other pages show too. */
export const sharedTexts = (spec: SiteSpec): Map<string, string> =>
  new Map(spec.parts.flatMap((p) => p.texts.flatMap((t) => (t.shared ? [[t.id, t.shared]] : []))));

/**
 * The whole page as it was. Its address stays: links and Google know it, and
 * changing it back is a step of its own. So do words other pages show too. Parts
 * made here are put away, not lost.
 */
export function wholeOriginal(spec: SiteSpec, original: SiteData, now: SiteData): SiteData {
  const shared = sharedTexts(spec);
  return {
    ...original,
    slug: now.slug,
    texts: Object.fromEntries(
      Object.entries(original.texts).map(([id, t]) => [
        id,
        shared.has(id) ? (now.texts[id] ?? t) : t,
      ]),
    ),
    parts: [
      ...original.parts,
      ...now.parts
        .filter((i) => i.content && !original.parts.some((o) => o.key === i.key))
        .map((i) => ({ ...i, hidden: true, removed: true })),
    ],
  };
}

/** "3 changes, 1 new part", or none. */
export function countChanges(changes: Change[]): string {
  const added = changes.filter((c) => c.added).length;
  const rest = changes.length - added;
  return [
    rest ? `${rest} change${rest === 1 ? '' : 's'}` : '',
    added ? `${added} new part${added === 1 ? '' : 's'}` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

/** The parts of the page that carry questions, and the field that holds them. */
export const faqTexts = (parts: SpecPart[]) =>
  parts.flatMap((part) =>
    part.texts.flatMap((t) => {
      const list = Object.entries(t.fields).find(
        ([, f]) =>
          f.kind === 'list' &&
          (('question' in f.item && 'answer' in f.item) || ('q' in f.item && 'a' in f.item)),
      );
      return list ? [{ part, t, list: list[0] }] : [];
    }),
  );

/** A free key for a part made here. */
export function newPartKey(parts: LayoutItem[]): string {
  const used = new Set(parts.filter((p) => isAdded(p.key)).map((p) => p.key));
  let n = used.size + 1;
  while (used.has(`new-${n}`)) n++;
  return `new-${n}`;
}

/** What the editor tells its preview when there is something new to draw. */
export const PREVIEW_CHANGED = 'page-preview-changed';
