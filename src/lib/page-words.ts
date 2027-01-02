import {
  contentLinks,
  fullFaq,
  inlineText,
  walk,
  type Block,
  type CardItem,
  type Doc,
  type PriceItem,
} from './blog-content';
import { showsLinks, type Field } from './content/schema';
import { firstText, readSchema, type PageData, type PageLink } from './custom-page';
import { findLinks, stripMarkdown } from './markdown-links';
import { metaDescription, siteTitle, wholeTitle, type OwnMeta } from './meta-text';
import { isHidden, type SiteData, type SiteSpec } from './site-edit';

/**
 * One reading of a page for everything that checks its words: a page made in
 * the admin and a page of the website come out in the same shape, each piece
 * knowing where it is changed. Hidden and removed parts are left out, and so are
 * the parts the website fills by itself. Pure.
 */

export type FixTab = 'content' | 'faqs' | 'links' | 'design' | 'menu' | 'seo' | 'keywords' | 'ai';

/** Where something is put right. */
export type Spot = {
  tab: FixTab;
  field?: string;
  /** The block of a page made here. */
  block?: number;
  /** The part of a page of the website. */
  part?: string;
};

export const PLACES = [
  ['h1', 'Title (H1)'],
  ['answer', 'Short answer'],
  ['heading', 'Headings'],
  ['text', 'Text'],
  ['card', 'Cards'],
  ['faq', 'FAQs'],
  ['button', 'Buttons'],
  ['alt', 'Picture text (alt)'],
] as const;
export type Place = (typeof PLACES)[number][0];

export type Piece = {
  place: Place;
  /** One heading, one paragraph, one answer. */
  text: string;
  /** A heading, a question or a name: not a sentence of the text. */
  short?: boolean;
  /** The same text with what is a link already blanked out, where a link can be laid on it. */
  free?: string;
  at: Spot;
};

export type PageWords = {
  /** The page's id, its route, or the address of a blog post. */
  id: string;
  name: string;
  path: string;
  /** As search engines read it, the brand included. */
  title: string;
  /** Nothing was written and nothing stands in for it. */
  titleEmpty: boolean;
  description: string;
  descriptionEmpty: boolean;
  keyword: string;
  others: string[];
  indexed: boolean;
  redirected: boolean;
  h1: string;
  pieces: Piece[];
  questions: { question: string; answer: string; at: Spot }[];
  /** Headings below the title in their order; null where the code sets their levels. */
  levels: { level: number; text: string; at: Spot }[] | null;
  /** Addresses it links to, other websites too. */
  out: string[];
  /** The words made into a link in Interlinks, and where each leads. */
  links: { text: string; href: string }[];
  /** Parts of the website that are made of links, such as the list of services. */
  liveLinks: boolean;
  pictures: { alt: string; at: Spot }[];
  /** Places for a picture nobody has chosen yet. */
  missing: { alt: string; at: Spot }[];
  /** What is wrong with the schema typed for it. */
  schemaError: string;
  /** A list, cards, a table or prices. */
  listed: boolean;
  byline: boolean;
  firstHand: boolean;
  /** Made here, or one of the website's own. */
  mine: boolean;
};

/** What a linked text looks like to a search for words that are free. */
const GAP = ' \u0001 ';
const LINKED = /\[[^\]]+\]\([^)\s]+\)/g;
const freeText = (source: string) => stripMarkdown(source.replace(LINKED, GAP));
const lines = (source: string) =>
  source
    .split(/\n+/)
    .map((l) => l.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '').trim())
    .filter(Boolean);
const filled = (t: unknown) => String(t ?? '').trim();
/** The marks the website fills in: its own name, and figures that are not words. */
const spoken = (t: string, brand: string) =>
  t.replace(/\{brand\}/g, brand).replace(/\{[a-z_]+\}/g, ' ');

// ---------------------------------------------------------------------------
// Blocks
// ---------------------------------------------------------------------------

type Read = Pick<PageWords, 'pieces' | 'questions' | 'pictures' | 'missing' | 'out' | 'listed'> & {
  levels: NonNullable<PageWords['levels']>;
};
const laid = (links: PageLink[], about: About) =>
  links.map((l) => ({ text: l.text, href: about.hrefOf(l) })).filter((l) => l.href);
const nothing = (): Read => ({
  pieces: [],
  questions: [],
  pictures: [],
  missing: [],
  out: [],
  levels: [],
  listed: false,
});

const plainInline = (b: Block) =>
  (b.content ?? [])
    .map((n) =>
      n.type === 'hardBreak'
        ? ' '
        : n.marks?.some((m) => m.type === 'link' || m.type === 'code')
          ? GAP
          : (n.text ?? ''),
    )
    .join('');

/** Adds what a visitor reads in the blocks of a text. */
function readBlocks(doc: Doc, spot: (at: number, b: Block) => Spot, to: Read): void {
  doc.content.forEach((top, n) => {
    if (top.attrs?.hidden === true) return;
    const at = spot(n, top);
    const part: Doc = { type: 'doc', content: [top] };
    to.out.push(...contentLinks(part));
    const add = (place: Place, text: unknown, short = false, free?: string) => {
      if (filled(text)) {
        to.pieces.push({
          place,
          text: filled(text),
          at,
          ...(short ? { short } : {}),
          ...(free !== undefined ? { free } : {}),
        });
      }
    };
    const heading = (text: unknown, level: number) => {
      if (!filled(text)) return;
      add('heading', text, true);
      to.levels.push({ level, text: filled(text), at });
    };
    for (const b of walk(part)) {
      const a = b.attrs ?? {};
      switch (b.type) {
        case 'heading':
          heading(inlineText(b), Number(a.level) || 2);
          break;
        case 'paragraph':
          add('text', inlineText(b), false, plainInline(b));
          break;
        case 'bulletList':
        case 'orderedList':
        case 'table':
          to.listed = true;
          break;
        case 'image':
          if (!a.path) {
            to.missing.push({ alt: filled(a.alt), at });
            break;
          }
          to.pictures.push({ alt: filled(a.alt), at });
          add('alt', a.alt);
          add('text', a.caption);
          break;
        case 'embed':
          add('text', a.caption);
          break;
        case 'button':
          add('button', a.label, true);
          break;
        case 'cta':
          heading(a.heading, 2);
          for (const l of lines(String(a.text ?? ''))) add('text', stripMarkdown(l));
          add('button', a.label, true);
          break;
        case 'faq':
          heading(a.heading, 2);
          for (const q of (a.items as { question: string; answer: string }[] | undefined) ?? []) {
            to.questions.push({ question: filled(q.question), answer: filled(q.answer), at });
          }
          for (const q of fullFaq(b)) {
            add('faq', q.question, true);
            for (const l of lines(q.answer)) add('faq', stripMarkdown(l));
          }
          break;
        case 'cards':
          to.listed = true;
          for (const i of (a.items as CardItem[] | undefined) ?? []) {
            add('card', i.title, true);
            for (const l of lines(i.text ?? '')) add('card', stripMarkdown(l));
            add('button', i.label, true);
            if (i.image) {
              to.pictures.push({ alt: filled(i.image.alt), at });
              add('alt', i.image.alt);
            }
          }
          break;
        case 'pricing':
          to.listed = true;
          // Prices of a service come from its own screen.
          if (a.service) break;
          for (const i of (a.items as PriceItem[] | undefined) ?? []) {
            add('card', i.name, true);
            for (const l of lines(`${i.text ?? ''}\n${i.points ?? ''}`)) add('card', l);
            add('button', i.label, true);
          }
          break;
        case 'childPages':
          heading(a.heading, 2);
          to.listed = true;
          break;
      }
    }
  });
}

// ---------------------------------------------------------------------------
// A page made in the admin
// ---------------------------------------------------------------------------

/** What the checks need of a page besides its own data. */
export type About = {
  id: string;
  name: string;
  path: string;
  title: string;
  description: string;
  brand: string;
  /** The address a link leads to now. */
  hrefOf: (l: PageLink) => string;
};

type Around = Pick<About, 'id' | 'path' | 'brand' | 'hrefOf'>;

/** The title and description Google gets for a page made here. */
export const aboutPage = (p: PageData, around: Around): About => ({
  ...around,
  name: p.title || 'Untitled page',
  title: wholeTitle(p.seo_title || p.title, around.brand),
  description: p.seo_description || metaDescription(firstText(p), p.title),
});
/** And for a page of the website, whose own texts stand in for what nobody typed. */
export const aboutSite = (
  spec: SiteSpec,
  data: SiteData,
  own: OwnMeta,
  around: Omit<Around, 'id'>,
): About => ({
  ...around,
  id: spec.route,
  name: data.short_name || spec.name,
  title: spec.hasSeo
    ? siteTitle(data.seo.title.trim(), own.title, spec.route, around.brand)
    : spec.name,
  description: data.seo.description.trim() || own.description,
});

function answerOf(p: Pick<PageData, 'short_answer'>, to: Read): void {
  const { question, answer } = p.short_answer;
  const at: Spot = { tab: 'faqs', field: 'question' };
  if (filled(question)) {
    to.pieces.push({ place: 'answer', text: filled(question), short: true, at });
    to.questions.push({ question: filled(question), answer: filled(answer), at });
  }
  for (const l of lines(answer)) to.pieces.push({ place: 'answer', text: stripMarkdown(l), at });
}

export function wordsOfPage(p: PageData, about: About): PageWords {
  const to = nothing();
  const top: Spot = { tab: 'content', field: 'title' };
  if (filled(p.title)) to.pieces.push({ place: 'h1', text: filled(p.title), short: true, at: top });
  answerOf(p, to);
  readBlocks(
    p.content,
    (n, b) =>
      b.type === 'faq' ? { tab: 'faqs', field: `faq-${n}` } : { tab: 'content', block: n },
    to,
  );
  if (p.hero.image && p.hero.place !== 'none') {
    const at: Spot = { tab: 'content', field: 'hero-alt' };
    to.pictures.unshift({ alt: filled(p.hero.alt), at });
    if (filled(p.hero.alt)) to.pieces.push({ place: 'alt', text: filled(p.hero.alt), at });
  }
  const own = readSchema(p.schema_custom);
  const links = laid(p.links, about);
  return {
    ...to,
    id: about.id,
    name: about.name,
    path: about.path,
    title: about.title,
    titleEmpty: !filled(p.seo_title),
    description: about.description,
    descriptionEmpty: !filled(p.seo_description),
    keyword: filled(p.focus_keyword),
    others: p.other_keywords,
    indexed: !p.noindex,
    redirected: Boolean(filled(p.redirect_to)),
    h1: filled(p.title),
    out: [...to.out, ...links.map((l) => l.href)],
    links,
    liveLinks: false,
    schemaError: 'error' in own ? own.error : '',
    byline: p.design.byline,
    firstHand: p.first_hand,
    mine: true,
  };
}

// ---------------------------------------------------------------------------
// A page of the website
// ---------------------------------------------------------------------------

/** The fields that make the title of a page, as the pages write it. */
const H1 = /^(?:h1|title|highlight|heading(?:_(?:start|highlight|after|end))?)$/;
const HEADING = /(?:^|_)(?:heading|title|heading_line2|h1)$/;
/** Words that stand in a form or show only now and then. */
const ASIDE = /placeholder|crumb|empty|notice|error|busy|unsupported|blocked|failed|_one$|_many$/;
/** Parts that are links to other pages of the website, drawn by the code. */
const LINK_PARTS = new Set(['related', 'guides', 'groups', 'industries', 'tools', 'posts']);

/** The title of a page of the website. */
export function siteHeading(spec: SiteSpec, data: SiteData, brand: string): string {
  const first = spec.parts[0]?.texts[0];
  if (!first) return spec.name;
  const values = data.texts[first.id]?.data ?? {};
  const words = Object.entries(first.fields)
    .filter(([k, f]) => H1.test(k) && (f.kind === 'text' || f.kind === 'textarea'))
    .map(([k]) => filled(values[k]))
    .filter(Boolean)
    .join(' ');
  return spoken(words, brand).replace(/\s+/g, ' ').trim() || spec.name;
}

export function wordsOfSite(spec: SiteSpec, data: SiteData, about: About): PageWords {
  const to = nothing();
  const h1 = siteHeading(spec, data, about.brand);
  const topPart = spec.parts[0];
  let liveLinks = false;

  const readField = (
    key: string,
    field: Field,
    value: unknown,
    at: Spot,
    shared: boolean,
    top: boolean,
  ) => {
    const add = (place: Place, text: unknown, short = false, source?: string) => {
      if (filled(text)) {
        to.pieces.push({
          place,
          text: filled(text),
          at,
          ...(short ? { short } : {}),
          ...(source !== undefined ? { free: freeText(source) } : {}),
        });
      }
    };
    const open = showsLinks(field);
    switch (field.kind) {
      case 'text':
        if (ASIDE.test(key) || (top && H1.test(key))) break;
        if (HEADING.test(key)) add('heading', value, true);
        // Small labels of a part many pages share say nothing about this page.
        else if (!shared) add('text', stripMarkdown(filled(value)), !open);
        break;
      case 'textarea':
        if (ASIDE.test(key) || (top && H1.test(key))) break;
        if (HEADING.test(key)) add('heading', filled(value).replace(/\s+/g, ' '), true);
        else {
          for (const l of lines(filled(value))) {
            add('text', stripMarkdown(l), false, open ? l : undefined);
            to.out.push(...findLinks(l).map((x) => x.href));
          }
        }
        break;
      case 'link': {
        const l = value as { label?: string; href?: string } | undefined;
        if (!l?.href) break;
        add('button', l.label, true);
        to.out.push(l.href);
        break;
      }
      case 'list': {
        const items = (value as Record<string, unknown>[] | undefined) ?? [];
        const keys = Object.keys(field.item);
        const [q, a] = [
          keys.find((k) => /^q(uestion)?$/.test(k)),
          keys.find((k) => /^a(nswer)?$/.test(k)),
        ];
        if (q && a) {
          const faq: Spot = { tab: 'faqs', part: at.part };
          const answers = field.item[a];
          for (const i of items) {
            const [question, answer] = [filled(i[q]), filled(i[a])];
            to.questions.push({ question, answer, at: faq });
            if (!question || !answer) continue;
            to.pieces.push({ place: 'faq', text: question, short: true, at: faq });
            for (const l of lines(answer)) {
              to.pieces.push({
                place: 'faq',
                text: stripMarkdown(l),
                at: faq,
                ...(answers && showsLinks(answers) ? { free: freeText(l) } : {}),
              });
              to.out.push(...findLinks(l).map((x) => x.href));
            }
          }
          break;
        }
        to.listed = to.listed || items.length > 1;
        for (const i of items) {
          for (const [k, f] of Object.entries(field.item)) {
            if (f.kind === 'link') readField(k, f, i[k], at, shared, false);
            else if (f.kind === 'text' || f.kind === 'textarea') {
              // The policies are headings with text under them, not cards.
              if (k === 'heading') add('heading', i[k], true);
              else {
                const place = keys.includes('heading') ? 'text' : 'card';
                for (const l of lines(filled(i[k]))) {
                  add(place, stripMarkdown(l), f.kind === 'text', showsLinks(f) ? l : undefined);
                  to.out.push(...findLinks(l).map((x) => x.href));
                }
              }
            }
          }
        }
        break;
      }
    }
  };

  const readPart = (key: string) => {
    const part = spec.parts.find((p) => p.key === key);
    if (!part) return;
    liveLinks ||= Boolean(part.working) || LINK_PARTS.has(key);
    // What the website fills in by itself is not this page's writing.
    if (part.working) return;
    for (const t of part.texts) {
      const text = data.texts[t.id];
      if (!text || (t.hideable && !text.on)) continue;
      for (const [k, f] of Object.entries(t.fields)) {
        readField(
          k,
          f,
          text.data[k],
          { tab: 'content', part: part.key },
          Boolean(t.shared),
          part === topPart && t === part.texts[0],
        );
      }
    }
  };

  to.pieces.push({
    place: 'h1',
    text: h1,
    short: true,
    at: { tab: 'content', part: topPart?.key },
  });
  if (spec.hasTop && topPart) readPart(topPart.key);
  answerOf(data, to);
  for (const item of data.parts) {
    if (item.removed || isHidden(spec, data, item)) continue;
    if (item.content) {
      readBlocks(
        item.content,
        (_, b) =>
          b.type === 'faq'
            ? { tab: 'faqs', field: `faq-${item.key}` }
            : { tab: 'content', part: item.key },
        to,
      );
    } else readPart(item.key);
  }
  if (data.hero.image && data.hero.place !== 'none') {
    const at: Spot = { tab: 'content', field: 'hero-alt' };
    to.pictures.unshift({ alt: filled(data.hero.alt), at });
    if (filled(data.hero.alt)) to.pieces.push({ place: 'alt', text: filled(data.hero.alt), at });
  }
  for (const p of to.pieces) {
    p.text = spoken(p.text, about.brand);
    if (p.free !== undefined) p.free = spoken(p.free, about.brand);
  }
  const links = laid(data.links, about);
  return {
    ...to,
    id: spec.route,
    name: about.name,
    path: about.path,
    title: about.title,
    titleEmpty: !about.title,
    description: about.description,
    descriptionEmpty: !about.description,
    keyword: filled(data.focus_keyword),
    others: data.other_keywords,
    indexed: spec.hasSeo && !data.seo.noindex,
    redirected: false,
    h1,
    // The website's own parts set the levels of their headings.
    levels: to.levels.length ? to.levels : null,
    out: [...to.out, ...links.map((l) => l.href)],
    links,
    liveLinks,
    schemaError: '',
    byline: false,
    firstHand: data.first_hand,
    mine: false,
  };
}
