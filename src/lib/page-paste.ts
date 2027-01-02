import { markdownToBlocks, type Block, type FaqItem } from './blog-content';
import { PAGE_FONTS, SCHEMA_TYPES, phrase } from './custom-page';
import { HERO_PLACES } from '@/components/hero-image';
import type { PageData, PageDesign, PageLink } from './custom-page';
import type { Field } from './content/schema';
import { slugify } from './form-data';
import { sameText } from './keywords';
import { stripMarkdown } from './markdown-links';
import { linksTo } from './page-links';
import { PasteError, fromParts, questions, record, toPart, words, type Part } from './page-parts';
import { faqTexts, newPartKey, type SiteData, type SiteSpec } from './site-edit';
import type { LayoutItem } from './site-layout';
import { linkTexts } from './text-links';
import { inlineText, shownContent, walk, type Doc } from './blog-content';

/**
 * "AI & paste": a page as JSON for Claude or ChatGPT, and their answer put back
 * into the page. Whatever they send is data: known keys are read, text stays
 * text, and a page that cannot be read leaves everything as it was. Pure.
 */

// ---------------------------------------------------------------------------
// What was pasted
// ---------------------------------------------------------------------------

export type Pasted =
  | { kind: 'html'; html: string }
  | { kind: 'json'; value: Record<string, unknown> }
  | { kind: 'schema'; text: string }
  | { kind: 'text'; text: string };

const FENCE = /```[a-z]*[ \t]*\n?([\s\S]*?)```/i;
const RULES_LINE = 'Reply with JSON only.';

export function readPaste(input: string): Pasted {
  const typed = input.trim();
  if (!typed) throw new PasteError('Paste the answer first.');
  // Our own instructions hold the page as JSON, so they would pass for an answer.
  if (typed.includes(RULES_LINE)) {
    throw new PasteError(
      'These are the instructions for Claude or ChatGPT. Give them to it, and paste its answer here.',
    );
  }
  const text = (FENCE.exec(typed)?.[1] ?? typed).trim();
  if (/^\s*export\s+default\b|\bclassName=|^\s*import\s.+\sfrom\s+['"]/m.test(text)) {
    throw new PasteError(
      'This is React code, which cannot run here. Ask for the same page as HTML, and paste that.',
    );
  }
  const json =
    /^[{[]/.test(text) || /"(?:parts|@type|@graph|seo|shortAnswer|addFaqs|links)"\s*:/.test(text);
  if (
    /^</.test(text) ||
    (!json && /<(?:!doctype|html|body|main|section|article|div|h[1-4]|p|ul|ol|table)\b/i.test(text))
  ) {
    if (/^<script[^>]*ld\+json/i.test(text) && !/<\/script>\s*\S/i.test(text)) {
      return { kind: 'schema', text: pretty(text) };
    }
    return { kind: 'html', html: text };
  }
  if (!json) return { kind: 'text', text };

  let value: unknown;
  try {
    const from = text.startsWith('[') ? 0 : text.indexOf('{');
    value = JSON.parse(
      text.slice(from, Math.max(text.lastIndexOf('}'), text.lastIndexOf(']')) + 1),
    );
  } catch (e) {
    throw new PasteError(
      `The JSON is cut off or has a mistake, so copy the whole answer again. (${e instanceof Error ? e.message : 'unreadable'})`,
    );
  }
  const first = record(Array.isArray(value) ? value[0] : value);
  if ('@type' in first || '@graph' in first || '@context' in first) {
    return { kind: 'schema', text: withContext([value].flat() as Record<string, unknown>[]) };
  }
  if (Array.isArray(value)) {
    // A bare list: questions, or the parts of the page.
    return { kind: 'json', value: 'question' in first ? { addFaqs: value } : { parts: value } };
  }
  return { kind: 'json', value: first };
}
/** Schema as it is kept: the line that says it is schema.org is easily left behind. */
function withContext(all: Record<string, unknown>[]): string {
  const full = all.map((x) => ('@context' in x ? x : { '@context': 'https://schema.org', ...x }));
  return JSON.stringify(full.length === 1 ? full[0] : full, null, 2);
}
function pretty(text: string): string {
  const inside = text.replace(/^<script[^>]*>/i, '').replace(/<\/script>\s*$/i, '');
  try {
    return withContext([JSON.parse(inside)].flat());
  } catch {
    throw new PasteError('This schema is cut off or has a mistake. Copy the whole of it again.');
  }
}

// ---------------------------------------------------------------------------
// A page made in the admin
// ---------------------------------------------------------------------------

/** What the page stands among. */
export type PasteAbout = {
  /** The pages a link may lead to, by address. */
  targets: Map<string, { page_id: string; href: string }>;
  /** The pages it can stand in, by address. */
  parents: Map<string, { parent_id: string; parent_path: string }>;
  /** The services whose saved prices a page can show. */
  services: ReadonlySet<string>;
  /** It was live once: its address is known and is not changed by a paste. */
  known: boolean;
};
export type Result<T> = { next: T; skipped: string[] };

const addressOf = (links: PageLink[], about: PasteAbout) =>
  links.flatMap((l) => {
    const to = l.page_id
      ? [...about.targets].find(([, t]) => t.page_id === l.page_id)?.[0]
      : l.href;
    return to ? [{ words: l.text, to }] : [];
  });
const exportDesign = (d: PageDesign) => ({
  font: d.fonts ? { headings: d.fonts.heading, text: d.fonts.text } : 'site',
  colours: d.colours
    ? { buttons: d.colours.button, top: d.colours.top, page: d.colours.page }
    : 'site',
  breadcrumbs: d.crumbs,
});

export function exportPage(p: PageData, about: PasteAbout): Record<string, unknown> {
  const place = [...about.parents].find(([, t]) =>
    p.parent_id ? t.parent_id === p.parent_id : p.parent_path && t.parent_path === p.parent_path,
  )?.[0];
  return {
    title: p.title,
    address: p.slug,
    place: place ?? 'main',
    seo: {
      title: p.seo_title,
      description: p.seo_description,
      keyword: p.focus_keyword,
      index: !p.noindex,
      schema: p.schema_type,
    },
    design: {
      ...exportDesign(p.design),
      topImage: p.hero.place,
      showWriter: p.design.byline,
    },
    shortAnswer: p.short_answer,
    // Without the empty line a page starts with, or that stands between two parts.
    parts: p.content.content.filter((b) => b.type !== 'paragraph' || inlineText(b)).map(toPart),
    links: addressOf(p.links, about),
  };
}

/** The words of an article a link can be laid on. */
export const linkable = (doc: Doc) =>
  [...walk(shownContent(doc))].filter((b) => b.type === 'paragraph').map(inlineText);

const KEYS = [
  'title',
  'address',
  'place',
  'seo',
  'design',
  'shortAnswer',
  'parts',
  'links',
  'addFaqs',
];
const none = (o: Record<string, unknown>, keys: string[]) => !keys.some((k) => k in o);
const unknown = (o: Record<string, unknown>, keys: string[]) =>
  Object.keys(o)
    .filter((k) => !keys.includes(k))
    .map((k) => `“${k.slice(0, 40)}”`);
const one = (v: unknown, what: string) => words(v, what).replace(/\s+/g, ' ');

function readDesign(raw: unknown, now: PageDesign): PageDesign {
  const d = record(raw);
  const font = record(d.font);
  const colours = record(d.colours);
  const colour = (v: unknown) =>
    /^#[0-9a-f]{6}$/i.test(String(v)) ? String(v).toLowerCase() : null;
  const [button, top, page] = [colours.buttons, colours.top, colours.page].map(colour);
  const named = (v: unknown) => PAGE_FONTS.find((f) => f === v);
  const [heading, text] = [named(font.headings), named(font.text)];
  return {
    ...now,
    fonts: d.font === 'site' ? null : heading && text ? { heading, text } : now.fonts,
    colours:
      d.colours === 'site' ? null : button && top && page ? { button, top, page } : now.colours,
    crumbs: typeof d.breadcrumbs === 'boolean' ? d.breadcrumbs : now.crumbs,
    byline: typeof d.showWriter === 'boolean' ? d.showWriter : now.byline,
  };
}

/** Links from the answer on top of those the page has, one to an address. */
function readLinks(
  raw: unknown,
  now: PageLink[],
  about: PasteAbout,
  onPage: (text: string) => boolean,
  skipped: string[],
): PageLink[] {
  if (!Array.isArray(raw)) throw new PasteError('“links” is not a list.');
  const out = [...now];
  for (const l of raw.map(record)) {
    const text = one(l.words ?? l.text, 'A link');
    const to = linksTo(one(l.to ?? l.href, 'A link'), about.targets);
    const at =
      to && out.findIndex((x) => (to.page_id ? x.page_id === to.page_id : x.href === to.href));
    if (!text || !to) skipped.push(`the link “${text}” (no such page)`);
    else if (!onPage(text)) skipped.push(`the link “${text}” (these words are not in the text)`);
    else if (at !== null && at !== undefined && at >= 0) out[at] = { text, ...to };
    else out.push({ text, ...to });
  }
  return out;
}

const readAnswer = (raw: unknown, now: PageData['short_answer']) => {
  const a = record(raw);
  return {
    question: 'question' in a ? one(a.question, '“shortAnswer”').slice(0, 300) : now.question,
    answer: 'answer' in a ? words(a.answer, '“shortAnswer”').slice(0, 2000) : now.answer,
  };
};

/** Only the questions nobody asks on the page yet. */
const fresh = (items: FaqItem[], there: string[]) => {
  const seen = new Set(there.map(sameText));
  return items.filter((i) => {
    const key = sameText(i.question);
    return key && !seen.has(key) && Boolean(seen.add(key));
  });
};
const faqItems = (b: Block) => (b.attrs?.items as FaqItem[] | undefined) ?? [];
const faqBlock = (items: FaqItem[]): Block => ({ type: 'faq', attrs: { heading: 'FAQs', items } });

export function importPage(
  p: PageData,
  o: Record<string, unknown>,
  about: PasteAbout,
): Result<PageData> {
  if (none(o, KEYS)) {
    throw new PasteError(
      'No part of a page was found in this JSON. Use “Copy page with instructions” and paste the answer to that.',
    );
  }
  const skipped = unknown(o, KEYS);
  const next: PageData = { ...p };
  if ('title' in o) next.title = one(o.title, '“title”').slice(0, 160) || p.title;
  if ('address' in o) {
    const slug = slugify(one(o.address, '“address”').split('/').filter(Boolean).at(-1) ?? '');
    if (slug && slug !== p.slug) {
      if (about.known) skipped.push('the address (it is live; change it in the Content tab)');
      else next.slug = slug.slice(0, 80);
    }
  }
  if ('place' in o) {
    const place = one(o.place, '“place”');
    const to = about.parents.get(place);
    if (place === 'main' || !place) Object.assign(next, { parent_id: '', parent_path: '' });
    else if (to) Object.assign(next, to);
    else skipped.push(`the place “${place.slice(0, 80)}” (no such page)`);
  }

  const seo = record(o.seo);
  if (seo.title) next.seo_title = one(seo.title, '“seo.title”').slice(0, 200);
  if (seo.description) {
    next.seo_description = one(seo.description, '“seo.description”').slice(0, 400);
  }
  if (seo.keyword) next.focus_keyword = one(seo.keyword, '“seo.keyword”').slice(0, 120);
  if (typeof seo.index === 'boolean') next.noindex = !seo.index;
  next.schema_type = SCHEMA_TYPES.find((t) => t === seo.schema) ?? p.schema_type;
  if (o.design) {
    next.design = readDesign(o.design, p.design);
    const place = HERO_PLACES.find((h) => h === record(o.design).topImage);
    if (place) next.hero = { ...p.hero, place };
  }
  if (o.shortAnswer) next.short_answer = readAnswer(o.shortAnswer, p.short_answer);

  if ('parts' in o) {
    const read = fromParts(o.parts, p.content.content, about.services);
    if (!read.blocks.length) throw new PasteError('“parts” has nothing in it that can be read.');
    skipped.push(...read.skipped);
    next.content = { type: 'doc', content: read.blocks };
  }
  if (o.addFaqs) {
    const all = next.content.content;
    const there = [
      next.short_answer.question,
      ...all.filter((b) => b.type === 'faq').flatMap((b) => faqItems(b).map((i) => i.question)),
    ];
    const add = fresh(questions(o.addFaqs, '“addFaqs”'), there);
    const last = all.findLastIndex((b) => b.type === 'faq' && b.attrs?.hidden !== true);
    if (add.length) {
      next.content = {
        type: 'doc',
        content:
          last < 0
            ? [...all, faqBlock(add)]
            : all.map((b, i) =>
                i === last ? { ...b, attrs: { ...b.attrs, items: [...faqItems(b), ...add] } } : b,
              ),
      };
    }
  }
  if (o.links) {
    const text = linkable(next.content);
    next.links = readLinks(
      o.links,
      p.links,
      about,
      (t) => text.some((x) => phrase(t).test(x)),
      skipped,
    );
  }
  return { next, skipped };
}

// ---------------------------------------------------------------------------
// A page of the website
// ---------------------------------------------------------------------------

/** The fields that hold words; switches, icons and pictures are not for a paste. */
const wordy = (f: Field) => f.kind === 'text' || f.kind === 'textarea' || f.kind === 'link';

const fieldOut = (f: Field, v: unknown): unknown => {
  if (f.kind === 'link') {
    const l = record(v);
    return { label: l.label ?? '', to: l.href ?? '' };
  }
  if (f.kind === 'list') {
    return ((v as Record<string, unknown>[] | undefined) ?? []).map((i) =>
      Object.fromEntries(
        Object.entries(f.item)
          .filter(([, x]) => wordy(x))
          .map(([k, x]) => [k, fieldOut(x, i[k])]),
      ),
    );
  }
  return v ?? '';
};
const ownTexts = (spec: SiteSpec) =>
  spec.parts.flatMap((p) => p.texts.filter((t) => !t.shared).map((t) => ({ ...t, part: p })));
/** The title of a page whose title is one field of its own. */
const titleOf = (spec: SiteSpec) =>
  spec.parts[0].texts
    .filter((t) => !t.shared)
    .flatMap((t) =>
      Object.entries(t.fields)
        .filter(([k, f]) => /^(?:h1|title|heading)$/.test(k) && wordy(f) && f.kind !== 'link')
        .map(([field]) => ({ id: t.id, field })),
    )[0];

export function exportSite(
  spec: SiteSpec,
  d: SiteData,
  path: string,
  own: { title: string; description: string },
  about: PasteAbout,
): Record<string, unknown> {
  const added = d.parts.filter((i) => i.content && !i.removed);
  // Several parts of a page may share one set of texts, each with fields of its own.
  const texts: Record<string, Record<string, unknown>> = {};
  for (const t of ownTexts(spec)) {
    const data = d.texts[t.id]?.data;
    const fields = Object.entries(t.fields).filter(([, f]) => wordy(f) || f.kind === 'list');
    if (!data || !fields.length) continue;
    texts[t.id] = {
      ...texts[t.id],
      ...Object.fromEntries(fields.map(([k, f]) => [k, fieldOut(f, data[k])])),
    };
  }
  return {
    page: d.short_name || spec.name,
    address: path,
    ...(spec.hasSeo
      ? {
          seo: {
            title: d.seo.title || own.title,
            description: d.seo.description || own.description,
            keyword: d.focus_keyword,
            index: !d.seo.noindex,
          },
        }
      : {}),
    design: exportDesign(d.design),
    shortAnswer: d.short_answer,
    texts,
    ...(added.length
      ? { newParts: Object.fromEntries(added.map((i) => [i.key, i.content!.content.map(toPart)])) }
      : {}),
    links: addressOf(d.links, about),
  };
}

/** One field from the answer, or undefined when it cannot be used. */
function fieldIn(f: Field, raw: unknown, now: unknown, at: string, skipped: string[]): unknown {
  const no = (why: string) => void skipped.push(`${at} (${why})`);
  // Sent back as it went out: kept to the letter, with a <tag> or a star in it.
  if (now !== undefined && JSON.stringify(raw) === JSON.stringify(fieldOut(f, now))) return now;
  switch (f.kind) {
    case 'text':
    case 'textarea': {
      const t = f.kind === 'text' ? one(raw, at) : words(raw, at);
      // Most fields show a star as a star.
      const plain = f.markdown || ('links' in f && f.links) ? t : stripMarkdown(t);
      if (!plain && now) return no('empty');
      if (f.max && plain.length > f.max) return no(`longer than ${f.max} characters`);
      return plain;
    }
    case 'link': {
      const l = record(raw);
      const label = one(l.label ?? l.text, at);
      const href = one(l.to ?? l.href, at);
      if (!label || !/^(?:\/(?!\/)|https:\/\/|mailto:|tel:|#)/.test(href)) return no('no address');
      return { label, href };
    }
    case 'list': {
      if (!Array.isArray(raw)) return no('not a list');
      if (raw.length > f.max) return no(`more than ${f.max} ${f.noun}s`);
      const old = (now as Record<string, unknown>[] | undefined) ?? [];
      const name = Object.entries(f.item).find(([, x]) => x.kind === 'text')?.[0];
      return raw.map(record).map((item, i) => {
        // Its picture and icon stay with an item that keeps its name or its place.
        const like =
          old.find((x) => name && x[name] && x[name] === item[name]) ??
          (raw.length === old.length ? old[i] : undefined);
        const out: Record<string, unknown> = {};
        for (const [k, sub] of Object.entries(f.item)) {
          const before =
            like?.[k] ?? (sub.kind === 'image' ? { media_id: null, alt: '' } : sub.default);
          const value =
            wordy(sub) && k in item
              ? fieldIn(sub, item[k], like?.[k], `${at}, ${f.noun} ${i + 1}`, skipped)
              : undefined;
          out[k] = value === undefined ? before : value;
        }
        return out;
      });
    }
    default:
      return undefined;
  }
}

const SITE_KEYS = [
  'page',
  'address',
  'seo',
  'design',
  'shortAnswer',
  'texts',
  'newParts',
  'addParts',
  'links',
  'addFaqs',
];

/** Blocks as a new part of the page, after the last one that shows. */
function addPart(parts: LayoutItem[], content: Block[], after?: number): LayoutItem[] {
  const out = [...parts];
  const end = out.findLastIndex((i) => !i.removed) + 1;
  out.splice(after ?? end, 0, {
    key: newPartKey(parts),
    hidden: false,
    content: { type: 'doc', content },
  });
  return out;
}

export function importSite(
  spec: SiteSpec,
  d: SiteData,
  o: Record<string, unknown>,
  about: PasteAbout,
  /** What the page says to Google where nobody typed anything, as it was sent out. */
  own: { title: string; description: string },
): Result<SiteData> {
  const h1 = titleOf(spec);
  if (typeof o.title === 'string' && h1) {
    const texts = record(o.texts);
    o = {
      ...o,
      title: undefined,
      texts: { ...texts, [h1.id]: { [h1.field]: o.title, ...record(texts[h1.id]) } },
    };
  }
  // "parts" is what a page made here has; on this page it can only be added.
  if ('parts' in o && !('addParts' in o)) o = { ...o, addParts: o.parts, parts: undefined };
  if (none(o, SITE_KEYS.slice(2))) {
    throw new PasteError(
      'No part of this page was found in this JSON. Use “Copy page with instructions” and paste the answer to that.',
    );
  }
  const skipped = unknown(
    Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)),
    SITE_KEYS,
  );
  const next: SiteData = { ...d, texts: { ...d.texts } };
  const seo = record(o.seo);
  if (spec.hasSeo) {
    next.seo = {
      ...d.seo,
      ...(typeof seo.index === 'boolean' ? { noindex: !seo.index } : {}),
    };
    for (const [k, max] of [
      ['title', 200],
      ['description', 400],
    ] as const) {
      const t = seo[k] ? one(seo[k], `“seo.${k}”`).slice(0, max) : '';
      if (t && (d.seo[k] || t !== own[k])) next.seo[k] = t;
    }
  }
  if (seo.keyword) next.focus_keyword = one(seo.keyword, '“seo.keyword”').slice(0, 120);
  if (o.design) {
    next.design = { ...readDesign(o.design, d.design), byline: d.design.byline };
  }
  if (o.shortAnswer) next.short_answer = readAnswer(o.shortAnswer, d.short_answer);

  const mine = ownTexts(spec);
  for (const [id, raw] of Object.entries(record(o.texts))) {
    const parts = mine.filter((x) => x.id === id);
    if (!parts.length || !d.texts[id]) {
      skipped.push(`“${id.slice(0, 60)}” (not a part of this page)`);
      continue;
    }
    const data = { ...d.texts[id].data };
    for (const [k, v] of Object.entries(record(raw))) {
      const t = parts.find((x) => k in x.fields) ?? parts[0];
      const f = t.fields[k];
      const at = `${t.part.label}: ${f?.label ?? k.slice(0, 40)}`;
      if (!f || !(wordy(f) || f.kind === 'list')) {
        skipped.push(`${at} (cannot be changed here)`);
        continue;
      }
      const value = fieldIn(f, v, data[k], at, skipped);
      if (value !== undefined) data[k] = value;
    }
    next.texts[id] = { ...d.texts[id], data };
  }

  for (const [key, raw] of Object.entries(record(o.newParts))) {
    const item = d.parts.find((i) => i.key === key && i.content);
    if (!item) {
      skipped.push(`the new part “${key.slice(0, 40)}” (not on this page)`);
      continue;
    }
    const read = fromParts(raw, item.content!.content, about.services);
    skipped.push(...read.skipped);
    if (read.blocks.length) {
      next.parts = next.parts.map((i) =>
        i.key === key ? { ...i, content: { type: 'doc', content: read.blocks } } : i,
      );
    }
  }
  if (o.addParts) {
    const read = fromParts(o.addParts, [], about.services);
    skipped.push(...read.skipped);
    if (read.blocks.length) next.parts = addPart(next.parts, read.blocks);
  }
  if (o.addFaqs) Object.assign(next, addQuestions(spec, next, questions(o.addFaqs, '“addFaqs”')));
  if (o.links) {
    next.links = readLinks(o.links, d.links, about, onSitePage(spec, next), skipped);
  }
  return { next, skipped };
}

/** New questions go to the page's own list while it has room, then to a section of their own. */
function addQuestions(spec: SiteSpec, d: SiteData, items: FaqItem[]): Partial<SiteData> {
  const own = faqTexts(spec.parts).filter((x) => !x.t.shared && d.texts[x.t.id]);
  const asked = (i: Record<string, unknown>) => String(i.question ?? i.q ?? '');
  const sections = d.parts.flatMap((i) =>
    i.removed ? [] : (i.content?.content ?? []).filter((b) => b.type === 'faq'),
  );
  const add = fresh(items, [
    d.short_answer.question,
    ...own.flatMap((x) =>
      ((d.texts[x.t.id].data[x.list] as Record<string, unknown>[]) ?? []).map(asked),
    ),
    ...sections.flatMap((b) => faqItems(b).map((i) => i.question)),
  ]);
  const texts = { ...d.texts };
  let rest = add;
  const first = own[0];
  if (first) {
    const field = first.t.fields[first.list];
    const now = (texts[first.t.id].data[first.list] as Record<string, unknown>[]) ?? [];
    const room = field.kind === 'list' ? Math.max(0, field.max - now.length) : 0;
    const keys = field.kind === 'list' && 'q' in field.item ? ['q', 'a'] : ['question', 'answer'];
    const put = rest.slice(0, room).map((i) => ({ [keys[0]]: i.question, [keys[1]]: i.answer }));
    rest = rest.slice(room);
    texts[first.t.id] = {
      ...texts[first.t.id],
      data: { ...texts[first.t.id].data, [first.list]: [...now, ...put] },
    };
  }
  const after = first ? d.parts.findIndex((i) => i.key === first.part.key) + 1 : undefined;
  return {
    texts,
    parts: rest.length ? addPart(d.parts, [faqBlock(rest)], after || undefined) : d.parts,
  };
}

/** Whether words stand in a text of the page where a link can be laid on them. */
export function onSitePage(spec: SiteSpec, d: SiteData): (text: string) => boolean {
  const hidden = (key: string) => d.parts.some((i) => i.key === key && (i.hidden || i.removed));
  const texts = spec.parts
    .filter((p) => !hidden(p.key) && !(p.switch && d.texts[p.switch]?.on === false))
    .flatMap((p) => p.texts)
    .filter((t) => !t.shared && (!t.hideable || d.texts[t.id]?.on))
    .map((t) => ({ id: t.id, fields: t.fields }));
  const values = Object.fromEntries(Object.entries(d.texts).map(([id, t]) => [id, t.data]));
  const written = d.parts
    .filter((i) => i.content && !i.hidden && !i.removed)
    .flatMap((i) => linkable(i.content!));
  return (text) =>
    linkTexts(texts, values, [{ text, href: '/' }]).found.size > 0 ||
    written.some((p) => phrase(text).test(p));
}

// ---------------------------------------------------------------------------
// A whole page: HTML, or plain text with # headings
// ---------------------------------------------------------------------------

/** A page read from HTML or from text, before it goes into one of ours. */
export type Paper = {
  title: string;
  seo_title: string;
  seo_description: string;
  schema: string;
  blocks: Block[];
  /** Words that were a link to a page of this website. */
  links: { words: string; to: string }[];
  skipped: string[];
};

const FAQ = /\bfaqs?\b|common questions|frequently asked|^questions\b/i;
export const isFaqHeading = (text: string) => FAQ.test(text);

/** Plain text: "# " is the title, "## " a heading, and "-" a list. */
export function readText(text: string): Paper {
  let title = '';
  const body = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => {
      const h = /^#\s+(.+)$/.exec(l.trim());
      if (h && !title) {
        title = stripMarkdown(h[1])
          .replace(/<\/?[a-z][^>]*>/gi, '')
          .trim();
        return false;
      }
      return !/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(l);
    })
    .map((l) =>
      l
        .replace(/^(\s*)[•–]\s+/, '$1- ')
        .replace(/^#{4,6}\s/, '### ')
        // A question in bold with its answer on the next line.
        .replace(/^\s*(\*\*[^*]+\?\*\*|Q\d*[.:]\s.+\?)\s*$/, '$1\n'),
    )
    .join('\n');
  const blocks = gatherFaqs(markdownToBlocks(body.replace(/<\/?[a-z][^>]*>/gi, '')).content);
  if (!blocks.length) throw new PasteError('No text of a page was found in this.');
  return { title, seo_title: '', seo_description: '', schema: '', blocks, links: [], skipped: [] };
}

/** Under a heading such as "FAQs", smaller headings are questions and the text under each its answer. */
function gatherFaqs(blocks: Block[]): Block[] {
  const out: Block[] = [];
  let faq: { heading: string; items: FaqItem[]; loose: Block[] } | null = null;
  const close = () => {
    if (!faq) return;
    if (faq.items.length) {
      out.push({ type: 'faq', attrs: { heading: faq.heading, items: faq.items } }, ...faq.loose);
    } else {
      out.push(
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: faq.heading }] },
        ...faq.loose,
      );
    }
    faq = null;
  };
  for (const b of blocks) {
    const text = [...walk({ type: 'doc', content: [b] })]
      .filter((x) => x.type === 'paragraph' || x.type === 'heading')
      .map(inlineText)
      .join('\n');
    if (b.type === 'heading' && Number(b.attrs?.level) === 2) {
      close();
      if (isFaqHeading(text)) faq = { heading: text, items: [], loose: [] };
      else out.push(b);
      continue;
    }
    if (!faq) {
      out.push(b);
      continue;
    }
    const now: { heading: string; items: FaqItem[]; loose: Block[] } = faq;
    const bold = b.type === 'paragraph' && text.endsWith('?') && text.length <= 300;
    const last = now.items.at(-1);
    if (b.type === 'heading' || bold) now.items.push({ question: text, answer: '' });
    else if (last) last.answer = [last.answer, text].filter(Boolean).join('\n');
    else now.loose.push(b);
  }
  close();
  return out;
}

const paperLinks = (paper: Paper, now: PageLink[], about: PasteAbout, on: (t: string) => boolean) =>
  readLinks(paper.links, now, about, on, []);

/** The pasted page in place of this one; its address, place, look and menu stay. */
export function paperOnPage(
  p: PageData,
  paper: Paper,
  about: PasteAbout,
  whole: boolean,
): Result<PageData> {
  const content: Doc = { type: 'doc', content: paper.blocks };
  const text = linkable(content);
  const on = (t: string) => text.some((x) => phrase(t).test(x));
  return {
    next: {
      ...p,
      title: paper.title.slice(0, 160) || p.title,
      content,
      seo_title: paper.seo_title.slice(0, 200) || p.seo_title,
      seo_description: paper.seo_description.slice(0, 400) || p.seo_description,
      schema_custom: paper.schema || p.schema_custom,
      // Code is a new page; text may be the same page written again.
      short_answer: whole ? { question: '', answer: '' } : p.short_answer,
      links: paperLinks(paper, whole ? [] : p.links, about, on),
    },
    skipped: paper.skipped,
  };
}

/** On a page of the website a pasted page is added as a new part: its own parts stay. */
export function paperOnSite(
  spec: SiteSpec,
  d: SiteData,
  paper: Paper,
  about: PasteAbout,
): Result<SiteData> {
  const content: Block[] = [
    ...(paper.title
      ? [
          {
            type: 'heading',
            attrs: { level: 2 },
            content: [{ type: 'text', text: paper.title }],
          },
        ]
      : []),
    ...paper.blocks,
  ];
  const next: SiteData = {
    ...d,
    parts: addPart(d.parts, content),
    seo: spec.hasSeo
      ? {
          ...d.seo,
          title: paper.seo_title.slice(0, 200) || d.seo.title,
          description: paper.seo_description.slice(0, 400) || d.seo.description,
        }
      : d.seo,
  };
  next.links = paperLinks(paper, d.links, about, onSitePage(spec, next));
  return {
    next,
    skipped: [...paper.skipped, ...(paper.schema ? ['its schema (this page writes its own)'] : [])],
  };
}

// ---------------------------------------------------------------------------
// What to ask for
// ---------------------------------------------------------------------------

export const TASKS = [
  ['fix', 'Fix everything marked ! and improve on-page SEO'],
  ['keyword', 'Fix the keyword problems only'],
  ['faqs', 'Write more FAQs'],
  ['whole', 'Write the whole page again'],
  ['own', 'Only what I write below'],
] as const;
export type Task = (typeof TASKS)[number][0];

export function instructions({
  task,
  want,
  fixes,
  page,
  site,
  addresses,
  services,
  limits,
}: {
  task: Task;
  want: string;
  /** What the checks found, in words for the one who writes. */
  fixes: string[];
  page: Record<string, unknown>;
  /** One of the website's own pages: its texts have fixed places. */
  site: boolean;
  addresses: string[];
  /** The services whose saved prices a page can show. */
  services: string[];
  limits: { title: number; description: number };
}): string {
  const list = [...new Set(fixes)].map((f) => `- ${f}`);
  const job: Record<Task, string[]> = {
    fix: [
      'Improve the on-page SEO of this page and make it easy for AI assistants to quote.',
      ...(list.length ? ['Fix these first:', ...list] : []),
    ],
    keyword: [
      'Fix only the use of the focus keyword on this page. Leave everything else as it is.',
      ...(list.length ? ['What is wrong:', ...list] : []),
    ],
    faqs: [
      'Write 8 more FAQs for this page, with questions people really ask, and return them in "addFaqs": [{"question":"","answer":""}].',
    ],
    whole: [
      site || page.title
        ? 'Write the words of this whole page again, better, for the same topic.'
        : 'Write a complete new page.',
    ],
    own: ['Make only the change below.'],
  };
  return [
    ...job[task],
    ...(want.trim() || task === 'own' ? [`What I want: ${want.trim() || '[write it here]'}`] : []),
    '',
    'Rules:',
    ...(site
      ? [
          `- ${RULES_LINE} Send only the keys you change: seo, shortAnswer, texts, newParts, addParts, addFaqs, links.`,
          '- In "texts" keep the names of the parts and the fields as they are, and send only the fields you change. A list is always sent whole.',
          '- "addParts" is a list of new parts that go at the end of the page. Part types: h2, h3, h4, text, list, table, image, cards, pricing, button, faq (a heading and any number of questions). No h1.',
        ]
      : [
          `- ${RULES_LINE} Send only the keys you change: title, seo, shortAnswer, parts, addFaqs, links, design. If you send "parts", send the whole list, and send parts you do not change exactly as they are.`,
          '- Part types: h2, h3, h4, text, list, table, image, quote, callout, cards, pricing, businesses, childPages, button, cta, faq (a heading and any number of questions). No h1: the title is the h1.',
        ]),
    `- A {"type":"pricing","service":"…"} part shows the prices saved for a service, and follows them when they change. Services with prices: ${services.join(', ')}.`,
    '- Answer first, then explain. Short paragraphs, plain words, no keyword stuffing.',
    '- Keep my facts and prices. Do not invent numbers, results, reviews or promises. If a fact is missing, leave it out.',
    `- "links" is a list of {"words","to"}. "words" must already stand in the text, not in a heading. Allowed addresses: ${addresses.join(', ')}`,
    `- SEO title up to ${limits.title} characters with the brand, description up to ${limits.description}.`,
    '',
    JSON.stringify(page, null, 1),
  ].join('\n');
}

// ---------------------------------------------------------------------------
// What a paste changed
// ---------------------------------------------------------------------------

/** What is different between two states of a page made here, in words. */
export function pageChanges(a: PageData, b: PageData): string[] {
  const out: string[] = [];
  const is = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  const cut = (t: string) => (t.length > 70 ? `${t.slice(0, 69).trimEnd()}…` : t);
  const say = (name: string, x: string, y: string) => {
    if (x !== y) out.push(y ? `${name}: “${cut(y)}”` : `${name}: now empty`);
  };
  say('Title', a.title, b.title);
  say('Address', a.slug, b.slug);
  if (a.parent_id !== b.parent_id || a.parent_path !== b.parent_path) out.push('Place of the page');
  say('Meta title', a.seo_title, b.seo_title);
  say('Meta description', a.seo_description, b.seo_description);
  say('Focus keyword', a.focus_keyword, b.focus_keyword);
  if (a.noindex !== b.noindex) out.push(b.noindex ? 'Now noindex' : 'Now shown in Google');
  if (a.schema_type !== b.schema_type) out.push(`Schema type: ${b.schema_type}`);
  if (a.schema_custom !== b.schema_custom) out.push('Own schema');
  if (!is(a.short_answer, b.short_answer)) {
    out.push(`Short answer ${a.short_answer.answer ? 'changed' : 'added'}`);
  }
  const count = (p: PageData) =>
    p.content.content.reduce((n, x) => n + (x.type === 'faq' ? faqItems(x).length : 0), 0);
  const [q, r] = [count(a), count(b)];
  if (q !== r) out.push(`FAQs: ${q} before, ${r} now`);
  const [m, n] = [a.content.content.length, b.content.content.length];
  const key = (x: Block): string => JSON.stringify(toPart(x) satisfies Part);
  const old = new Set(a.content.content.map(key));
  const made = b.content.content.filter((x) => !old.has(key(x))).length;
  if (m !== n) out.push(`Parts of the page: ${m} before, ${n} now`);
  if (made) out.push(`${made} part${made === 1 ? '' : 's'} with new words`);
  if (!is(a.links, b.links))
    out.push(`Interlinks: ${a.links.length} before, ${b.links.length} now`);
  if (!is(a.design, b.design) || a.hero.place !== b.hero.place) out.push('Design');
  return out;
}
