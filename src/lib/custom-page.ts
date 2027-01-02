import { safeHref } from '@/components/markdown';
import { HERO_PLACES, type HeroPlace } from '@/components/hero-image';
import {
  fullFaq,
  inlineText,
  parseContent,
  shownContent,
  walk,
  type Block,
  type Doc,
  type FaqItem,
} from './blog-content';
import { slugify } from './form-data';

/**
 * A page made in Admin → Pages: its shape, and the reading of one that comes
 * from a browser. Pure functions, safe on server and client; the editor, the
 * preview and the public page all work on the same PageData.
 */

export type PageImage = {
  id: string;
  path: string;
  alt: string;
  width: number | null;
  height: number | null;
};

export type ShortAnswer = { question: string; answer: string };

/** A link laid on words already in the text. */
export type PageLink = {
  text: string;
  /** A page made here, by id, so the link survives a change of its address. */
  page_id: string;
  /** Or any address. */
  href: string;
};

export type PageColours = { button: string; top: string; page: string };

export type PageDesign = {
  /** Null keeps the website's own. */
  fonts: { heading: PageFont; text: PageFont } | null;
  colours: PageColours | null;
  width: 'wide' | 'narrow';
  crumbs: boolean;
  menu: boolean;
  footer: boolean;
  /** The writer's name and the date of the last change, under the page. */
  byline: boolean;
};

export type PageHeroSettings = {
  image: PageImage | null;
  phone: PageImage | null;
  alt: string;
  place: HeroPlace;
  x: number;
  y: number;
  dark: number;
};

export const PAGE_FONTS = [
  'Poppins',
  'Montserrat',
  'Roboto',
  'Open Sans',
  'Lora',
  'Merriweather',
  'Playfair Display',
  'Source Sans 3',
] as const;
export type PageFont = (typeof PAGE_FONTS)[number];

export const HEADER_PLACES = ['none', 'own', 'parent', 'link'] as const;
export type HeaderPlace = (typeof HEADER_PLACES)[number];

/** Footer columns, by their section in site_content. */
export const FOOTER_PLACES = [
  'footer_quick_links',
  'footer_core_services',
  'footer_ai_services',
  'footer_extra',
] as const;
export type FooterPlace = (typeof FOOTER_PLACES)[number];

export const SCHEMA_TYPES = ['WebPage', 'CollectionPage', 'Service', 'Article'] as const;
export type SchemaType = (typeof SCHEMA_TYPES)[number];

export type PageData = {
  slug: string;
  parent_id: string;
  parent_path: string;
  show_on_parent: boolean;
  title: string;
  kind: 'page' | 'landing';
  content: Doc;
  short_answer: ShortAnswer;
  links: PageLink[];
  focus_keyword: string;
  other_keywords: string[];
  first_hand: boolean;
  faq_schema: boolean;
  seo_title: string;
  seo_description: string;
  og_image: PageImage | null;
  noindex: boolean;
  design: PageDesign;
  header_place: HeaderPlace;
  header_label: string;
  /** The header link it stands under, when header_place is "link": its menu_items id. */
  header_under: string;
  footer_place: FooterPlace | '';
  hero: PageHeroSettings;
  schema_type: SchemaType;
  /** As it was typed: broken JSON is kept for the editor and left off the page. */
  schema_custom: string;
  redirect_to: string;
  redirect_code: 301 | 302;
};

export const SITE_DESIGN: PageDesign = {
  fonts: null,
  colours: null,
  width: 'wide',
  crumbs: true,
  menu: true,
  footer: true,
  byline: false,
};

/** What “My own choice” starts from: the website's own colours. */
export const SITE_COLOURS: PageColours = { button: '#0c8226', top: '#062347', page: '#ffffff' };

export const NO_HERO: PageHeroSettings = {
  image: null,
  phone: null,
  alt: '',
  place: 'none',
  x: 50,
  y: 50,
  dark: 60,
};

export const EMPTY_PAGE: PageData = {
  slug: '',
  parent_id: '',
  parent_path: '',
  show_on_parent: true,
  title: '',
  kind: 'page',
  content: { type: 'doc', content: [] },
  short_answer: { question: '', answer: '' },
  links: [],
  focus_keyword: '',
  other_keywords: [],
  first_hand: false,
  faq_schema: true,
  seo_title: '',
  seo_description: '',
  og_image: null,
  noindex: false,
  design: SITE_DESIGN,
  header_place: 'own',
  header_label: '',
  header_under: '',
  footer_place: '',
  hero: NO_HERO,
  schema_type: 'WebPage',
  schema_custom: '',
  redirect_to: '',
  redirect_code: 301,
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLOUR = /^#[0-9a-f]{6}$/i;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const oneOf = <T>(v: unknown, list: readonly T[], or: T): T =>
  list.includes(v as T) ? (v as T) : or;
const id = (v: unknown) => (UUID.test(String(v)) ? String(v) : '');
const within = (v: unknown, min: number, max: number, or: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : or;
const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

function image(v: unknown): PageImage | null {
  const i = record(v);
  if (!id(i.id)) return null;
  const size = (n: unknown) => (typeof n === 'number' && n > 0 ? Math.round(n) : null);
  return {
    id: String(i.id),
    path: str(i.path, 300),
    alt: str(i.alt, 300),
    width: size(i.width),
    height: size(i.height),
  };
}

export function parseDesign(v: unknown): PageDesign {
  const d = record(v);
  const fonts = record(d.fonts);
  const colours = record(d.colours);
  const colour = (key: keyof PageColours) =>
    COLOUR.test(String(colours[key])) ? String(colours[key]).toLowerCase() : SITE_COLOURS[key];
  return {
    fonts: d.fonts
      ? {
          heading: oneOf(fonts.heading, PAGE_FONTS, 'Poppins'),
          text: oneOf(fonts.text, PAGE_FONTS, 'Open Sans'),
        }
      : null,
    colours: d.colours
      ? { button: colour('button'), top: colour('top'), page: colour('page') }
      : null,
    width: d.width === 'narrow' ? 'narrow' : 'wide',
    crumbs: d.crumbs !== false,
    menu: d.menu !== false,
    footer: d.footer !== false,
    byline: d.byline === true,
  };
}

export function parseHero(v: unknown): PageHeroSettings {
  const h = record(v);
  const picture = image(h.image);
  return {
    image: picture,
    phone: picture ? image(h.phone) : null,
    alt: str(h.alt, 300),
    place: oneOf<HeroPlace>(h.place, HERO_PLACES, 'none'),
    x: within(h.x, 0, 100, 50),
    y: within(h.y, 0, 100, 50),
    dark: within(h.dark, 0, 90, 60),
  };
}

export function parseLinks(v: unknown): PageLink[] {
  const seen = new Set<string>();
  return (Array.isArray(v) ? v : []).slice(0, 200).flatMap((raw) => {
    const l = record(raw);
    const text = str(l.text, 160).replace(/\s+/g, ' ');
    const page = id(l.page_id);
    const href = page ? '' : (safeHref(str(l.href, 500)) ?? '');
    const to = page || href;
    // One link from a page to an address is enough.
    if (!text || !to || seen.has(to)) return [];
    seen.add(to);
    return [{ text, page_id: page, href }];
  });
}

/** The page rebuilt from known fields only; anything else in the input is dropped. */
export function parsePage(input: unknown): PageData {
  const p = record(input);
  const answer = record(p.short_answer);
  const parent = id(p.parent_id);
  const parentPath = parent
    ? ''
    : /^\/[a-z0-9][a-z0-9/-]*$/.test(String(p.parent_path))
      ? String(p.parent_path)
      : '';
  const inside = Boolean(parent || parentPath);
  const place = oneOf<HeaderPlace>(p.header_place, HEADER_PLACES, 'none');
  return {
    slug: slugify(str(p.slug, 200)),
    parent_id: parent,
    parent_path: parentPath,
    show_on_parent: p.show_on_parent !== false,
    title: str(p.title, 200).replace(/\s+/g, ' '),
    kind: p.kind === 'landing' ? 'landing' : 'page',
    content: parseContent(p.content ?? { type: 'doc', content: [] }),
    short_answer: { question: str(answer.question, 300), answer: str(answer.answer, 2000) },
    links: parseLinks(p.links),
    focus_keyword: str(p.focus_keyword, 100),
    other_keywords: [
      ...new Set(
        (Array.isArray(p.other_keywords) ? p.other_keywords : [])
          .map((k) => str(k, 100))
          .filter(Boolean),
      ),
    ].slice(0, 30),
    first_hand: p.first_hand === true,
    faq_schema: p.faq_schema !== false,
    seo_title: str(p.seo_title, 200),
    seo_description: str(p.seo_description, 400),
    og_image: image(p.og_image),
    noindex: p.noindex === true,
    design: parseDesign(p.design),
    // Under its main page only when it has one.
    header_place: place === 'parent' && !inside ? 'own' : place,
    header_label: str(p.header_label, 60),
    header_under: id(p.header_under),
    footer_place: oneOf<FooterPlace | ''>(p.footer_place, FOOTER_PLACES, ''),
    hero: parseHero(p.hero),
    schema_type: oneOf<SchemaType>(p.schema_type, SCHEMA_TYPES, 'WebPage'),
    schema_custom: str(p.schema_custom, 50_000),
    redirect_to: str(p.redirect_to, 1000),
    redirect_code: p.redirect_code === 302 ? 302 : 301,
  };
}

// ---------------------------------------------------------------------------
// Reading a page
// ---------------------------------------------------------------------------

/** The page's own JSON-LD, or what is wrong with it. */
export function readSchema(text: string): { data: Record<string, unknown>[] } | { error: string } {
  // Copied with its <script> tag around it.
  const raw = text
    .trim()
    .replace(/^<script[^>]*>/i, '')
    .replace(/<\/script>$/i, '')
    .trim();
  if (!raw) return { data: [] };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (e) {
    return {
      error: `This is not complete JSON: ${e instanceof Error ? e.message : 'unreadable'}.`,
    };
  }
  const list = Array.isArray(value) ? value : [value];
  for (const item of list) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { error: 'JSON-LD must be an object in { }, or a list of them.' };
    }
    if (!('@context' in item))
      return { error: 'The line "@context": "https://schema.org" is missing.' };
    if (!('@type' in item) && !('@graph' in item)) return { error: 'The "@type" is missing.' };
  }
  return { data: list as Record<string, unknown>[] };
}

/** Types Google wants only from real reviews; the editor warns about them. */
export const hasRatingSchema = (text: string) =>
  /"@type"\s*:\s*(?:\[[^\]]*)?"(?:Review|AggregateRating)"/i.test(text);

/** Every question a visitor can read on the page, the short answer first. */
export function pageQuestions(p: Pick<PageData, 'content' | 'short_answer'>): FaqItem[] {
  const faqs = [...walk(shownContent(p.content))].filter((b) => b.type === 'faq').flatMap(fullFaq);
  const first = p.short_answer.question && p.short_answer.answer ? [p.short_answer] : [];
  return [...first, ...faqs].filter((q) => q.question.trim() && q.answer.trim());
}

/** Blocks whose own words may carry a link: never a heading, a button or code. */
const LINKABLE = new Set(['paragraph']);

const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The phrase as whole words, whatever the case or the spaces between them. */
export const phrase = (text: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])${text.trim().split(/\s+/).map(escape).join('\\s+')}(?![\\p{L}\\p{N}])`,
    'iu',
  );

/**
 * The article with each link laid on the first place its words stand in the
 * text. Words that already are a link, or stand in a heading, stay as they are.
 */
export function applyLinks(doc: Doc, links: { text: string; href: string }[]): Doc {
  const waiting = links.filter((l) => l.text && l.href).map((l) => ({ ...l, re: phrase(l.text) }));
  if (!waiting.length) return doc;

  const linkText = (list: Block[]): Block[] =>
    list.flatMap((n) => {
      if (
        n.type !== 'text' ||
        !n.text ||
        n.marks?.some((m) => m.type === 'link' || m.type === 'code')
      ) {
        return [n];
      }
      for (const [i, l] of waiting.entries()) {
        const m = l.re.exec(n.text);
        if (!m) continue;
        waiting.splice(i, 1);
        const part = (text: string, href?: string): Block[] =>
          text
            ? [
                {
                  ...n,
                  text,
                  ...(href
                    ? { marks: [...(n.marks ?? []), { type: 'link', attrs: { href } }] }
                    : {}),
                },
              ]
            : [];
        return [
          ...linkText(part(n.text.slice(0, m.index))),
          ...part(m[0], l.href),
          ...linkText(part(n.text.slice(m.index + m[0].length))),
        ];
      }
      return [n];
    });

  const visit = (list: Block[]): Block[] =>
    list.map((b) => {
      if (!b.content || b.attrs?.hidden === true || !waiting.length) return b;
      if (LINKABLE.has(b.type)) return { ...b, content: linkText(b.content) };
      if (b.type === 'heading' || b.type === 'codeBlock') return b;
      return { ...b, content: visit(b.content) };
    });
  return { type: 'doc', content: visit(doc.content) };
}

/** The first plain words of a page, for a description nobody has written yet. */
export function firstText(p: Pick<PageData, 'content' | 'short_answer'>): string {
  if (p.short_answer.answer) return p.short_answer.answer;
  for (const b of walk(shownContent(p.content))) {
    if (b.type === 'paragraph' && inlineText(b).trim()) return inlineText(b).trim();
  }
  return '';
}

// ---------------------------------------------------------------------------
// Colours
// ---------------------------------------------------------------------------

const channel = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** WCAG contrast of two #rrggbb colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
const DARK_TEXT = '#0b1f3a';
/** White or dark text, whichever reads better on a colour. */
export const textOn = (hex: string) =>
  contrast(hex, '#ffffff') >= contrast(hex, DARK_TEXT) ? '#ffffff' : DARK_TEXT;

/** What is hard to read in the chosen colours, in words for the admin. */
export function colourWarnings(c: PageColours | null): string[] {
  if (!c) return [];
  const out: string[] = [];
  if (contrast(c.button, c.page) < 1.6) {
    out.push('The buttons are almost the same colour as the page. Choose another colour for one.');
  }
  for (const [name, hex] of [
    ['buttons', c.button],
    ['top', c.top],
  ] as const) {
    if (contrast(hex, textOn(hex)) < 4.5) {
      out.push(`Text on the ${name} is hard to read in this colour. A darker one reads better.`);
    }
  }
  return out;
}
