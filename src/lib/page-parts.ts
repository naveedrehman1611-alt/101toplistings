import {
  CALLOUT_TONES,
  LAYOUTS,
  MAX_BUSINESSES,
  embedFor,
  inlineText,
  markdownToBlocks,
  walk,
  type Block,
  type CardItem,
  type FaqItem,
  type Mark,
  type PriceItem,
} from './blog-content';
import { safeHref } from '@/components/markdown';

/**
 * The blocks of a page as plain JSON that a person, Claude or ChatGPT can read
 * and write, and back again. A part that comes back as it was sent keeps its
 * block untouched, pictures, colours and all; only what differs is made anew.
 * Pure.
 */

export type Part = { type: string } & Record<string, unknown>;

/** Said to the person who pasted; the page stays as it was. */
export class PasteError extends Error {}

const MARKS: Record<string, string> = { bold: '**', italic: '*' };

const withMarks = (text: string, marks: Mark[] = []): string => {
  const href = marks.find((m) => m.type === 'link')?.attrs?.href;
  const signs = marks.map((m) => MARKS[m.type] ?? '').join('');
  const words = text.trim();
  if (!words) return text;
  // Spaces stay outside the signs, or they would not be read back as bold.
  const [before, after] = [
    text.slice(0, text.indexOf(words)),
    text.slice(text.indexOf(words) + words.length),
  ];
  const marked = `${signs}${words}${[...signs].reverse().join('')}`;
  return `${before}${href ? `[${marked}](${href})` : marked}${after}`;
};

/** The words of a heading or a paragraph, with bold, italic and links in markdown. */
export const toMarkdown = (b: Block): string =>
  (b.content ?? [])
    .map((n) => (n.type === 'hardBreak' ? ' ' : withMarks(n.text ?? '', n.marks)))
    .join('');
const paragraphs = (b: Block) =>
  [...walk(b)]
    .filter((x) => x.type === 'paragraph')
    .map(toMarkdown)
    .filter((t) => t.trim());

/** Without what is empty, so that leaving a key out is the same as leaving it blank. */
const tidy = (o: Part): Part =>
  Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== '' && v !== undefined && v !== null && v !== false),
  ) as Part;

const button = (a: { label?: unknown; href?: unknown }) =>
  a.label ? { button: a.label, to: a.href } : {};

export function toPart(b: Block): Part {
  const a = b.attrs ?? {};
  const show = a.layout === 'list' ? 'list' : 'grid';
  const part = ((): Part => {
    switch (b.type) {
      case 'heading':
        return { type: `h${a.level ?? 2}`, text: toMarkdown(b) };
      case 'paragraph':
        return { type: 'text', text: toMarkdown(b) };
      case 'bulletList':
      case 'orderedList':
        return {
          type: 'list',
          numbered: b.type === 'orderedList',
          items: (b.content ?? []).map((i) => paragraphs(i).join(' ')),
        };
      case 'blockquote':
        return { type: 'quote', text: paragraphs(b).join('\n\n') };
      case 'callout':
        return { type: 'callout', tone: a.tone, text: paragraphs(b).join('\n\n') };
      case 'table':
        return {
          type: 'table',
          rows: (b.content ?? []).map((r) => (r.content ?? []).map((c) => paragraphs(c).join(' '))),
        };
      case 'codeBlock':
        return { type: 'code', text: inlineText(b) };
      case 'horizontalRule':
        return { type: 'line' };
      case 'image':
        return { type: 'image', picture: a.path, alt: a.alt, caption: a.caption };
      case 'embed':
        return { type: 'embed', url: a.url, caption: a.caption };
      case 'button':
        return { type: 'button', text: a.label, to: a.href };
      case 'cta':
        return { type: 'cta', heading: a.heading, text: a.text, ...button(a) };
      case 'faq':
        return {
          type: 'faq',
          heading: a.heading,
          questions: ((a.items as FaqItem[]) ?? []).map(({ question, answer }) => ({
            question,
            answer,
          })),
        };
      case 'cards':
        return {
          type: 'cards',
          show,
          items: ((a.items as CardItem[]) ?? []).map((i) =>
            tidyItem({ title: i.title, text: i.text, ...button(i) }),
          ),
        };
      case 'pricing':
        return a.service
          ? { type: 'pricing', show, service: a.service }
          : {
              type: 'pricing',
              show,
              items: ((a.items as PriceItem[]) ?? []).map((i) =>
                tidyItem({
                  name: i.name,
                  price: i.price,
                  per: i.per,
                  text: i.text,
                  points: lines(i.points),
                  ...button(i),
                  recommended: i.recommended,
                }),
              ),
            };
      case 'businesses':
        return { type: 'businesses', show, count: a.count };
      case 'childPages':
        return { type: 'childPages', show, heading: a.heading };
      case 'listing':
        return { type: 'listing', name: a.name };
      default:
        return { type: b.type };
    }
  })();
  return tidy(a.hidden === true ? { ...part, hidden: true } : part);
}
const lines = (t: unknown) =>
  String(t ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
const tidyItem = (o: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(o).filter(
      ([, v]) => v !== '' && v !== undefined && v !== false && !(Array.isArray(v) && !v.length),
    ),
  );

// ---------------------------------------------------------------------------
// Back
// ---------------------------------------------------------------------------

/** One value as text: tags are taken out, whatever they say. */
export function words(v: unknown, what: string): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' && typeof v !== 'number') throw new PasteError(`${what} is not text.`);
  return String(v)
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .trim();
}
const line = (v: unknown, what: string) => words(v, what).replace(/\s+/g, ' ');

export const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Words with their bold, italic and links, for a heading, a list or a cell. */
export const inline = (text: string): Block[] =>
  markdownToBlocks(`## ${text.replace(/\s+/g, ' ').trim()}`).content[0]?.content ?? [];
export const paragraph = (text: string): Block => ({ type: 'paragraph', content: inline(text) });
export const listBlock = (items: string[], numbered: boolean): Block => ({
  type: numbered ? 'orderedList' : 'bulletList',
  content: items.map((t) => ({ type: 'listItem', content: [paragraph(t)] })),
});
export const tableBlock = (rows: { text: string; head: boolean }[][]): Block => {
  const width = Math.max(...rows.map((r) => r.length));
  return {
    type: 'table',
    content: rows.map((r) => ({
      type: 'tableRow',
      // A row that is short would be refused by the writing screen.
      content: Array.from({ length: width }, (_, i) => ({
        type: r[i]?.head ? 'tableHeader' : 'tableCell',
        content: [paragraph(r[i]?.text ?? '')],
      })),
    })),
  };
};
/** A place for a picture: which one is chosen from Media afterwards. */
export const pictureToChoose = (alt: string, caption = ''): Block => ({
  type: 'image',
  attrs: { id: '', path: '', alt, caption, width: null, height: null, size: 'full' },
});

const stable = (v: unknown): string =>
  JSON.stringify(v, (_, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)))
      : x,
  );
const KINDS = new Set(
  'h2 h3 h4 text list quote callout table code line image embed button cta faq cards pricing businesses childPages listing authorBio newsletter'.split(
    ' ',
  ),
);
/** Names other than ours that answers use for the same thing. */
const SAME: Record<string, string> = {
  paragraph: 'text',
  p: 'text',
  h1: 'h2',
  h5: 'h4',
  h6: 'h4',
  faqs: 'faq',
  card: 'cards',
  divider: 'line',
  horizontalRule: 'line',
  codeBlock: 'code',
  blockquote: 'quote',
  prices: 'pricing',
};

/** Questions as they come: a list of {question, answer}. */
export function questions(v: unknown, what: string): FaqItem[] {
  if (!Array.isArray(v)) throw new PasteError(`${what} needs a list of questions.`);
  return v
    .map((raw) => {
      const q = record(raw);
      return {
        question: line(q.question ?? q.q, what),
        answer: words(q.answer ?? q.a, what),
      };
    })
    .filter((q) => q.question || q.answer);
}

/**
 * The parts as blocks. What is missing in a part that has to be there stops the
 * paste; a part nobody knows is left out and named.
 */
export function fromParts(
  value: unknown,
  before: Block[],
  /** The services with saved prices: pricing cards can only follow one of these. */
  services: ReadonlySet<string>,
  what = 'Part',
): Read {
  if (!Array.isArray(value)) throw new PasteError('“parts” is not a list.');
  const skipped: string[] = [];
  const parts = value.map((raw): Part => {
    const p = record(raw);
    const type = String(p.type ?? '');
    return { ...p, type: SAME[type] ?? type } as Part;
  });

  const old = before.map((b) => ({ b, part: toPart(b), used: false }));
  const keys = old.map((o) => stable(o.part));
  // Parts that came back as they went out, so that no other part takes their block.
  const kept = parts.map((p) => {
    const key = stable(tidy(p));
    const i = old.findIndex((o, k) => !o.used && keys[k] === key);
    if (i < 0) return null;
    old[i].used = true;
    return old[i].b;
  });

  const blocks = parts.flatMap((p, n): Block[] => {
    if (kept[n]) return [kept[n]];
    if (!KINDS.has(p.type)) {
      skipped.push(p.type ? `a part “${p.type.slice(0, 40)}”` : 'a part without a type');
      return [];
    }
    const like = old.find((o) => !o.used && o.part.type === p.type);
    if (like) like.used = true;
    if (p.type === 'pricing' && !p.items && p.service && !services.has(String(p.service))) {
      skipped.push(
        `${what.toLowerCase()} ${n + 1} (pricing): “${String(p.service).slice(0, 40)}” has no saved prices`,
      );
      return [];
    }
    const made = fresh(p, `${what} ${n + 1} (${p.type})`, like?.b.attrs ?? {}, before);
    if (!made.length) skipped.push(`${what.toLowerCase()} ${n + 1} (${p.type}), which is empty`);
    return p.hidden === true
      ? made.map((b) => ({ ...b, attrs: { ...b.attrs, hidden: true } }))
      : made;
  });
  return { blocks, skipped };
}
export type Read = { blocks: Block[]; skipped: string[] };

function fresh(p: Part, at: string, a: Record<string, unknown>, before: Block[]): Block[] {
  const layout =
    p.show === undefined ? (a.layout ?? LAYOUTS[0]) : p.show === 'list' ? 'list' : 'grid';
  const items = () => {
    if (!Array.isArray(p.items)) throw new PasteError(`${at} is not complete: “items” is missing.`);
    return p.items as unknown[];
  };
  const link = (o: Record<string, unknown>) => {
    const href = safeHref(line(o.to ?? o.href ?? o.link, at)) ?? '';
    const label = line(o.button ?? o.label, at);
    return href && label ? { label, href } : { label: '', href: '' };
  };
  switch (p.type) {
    case 'h2':
    case 'h3':
    case 'h4': {
      const content = inline(words(p.text, at));
      return content.length
        ? [{ type: 'heading', attrs: { level: Number(p.type[1]) }, content }]
        : [];
    }
    case 'text':
      return markdownToBlocks(words(p.text, at)).content;
    case 'list': {
      const all = items()
        .map((i) => line(record(i).text ?? i, at))
        .filter(Boolean);
      return all.length ? [listBlock(all, p.numbered === true)] : [];
    }
    case 'quote':
    case 'callout': {
      const content = words(p.text, at)
        .split(/\n\s*\n/)
        .filter((t) => t.trim())
        .map(paragraph);
      const tone = CALLOUT_TONES.find((t) => t === p.tone) ?? a.tone ?? 'info';
      return !content.length
        ? []
        : p.type === 'quote'
          ? [{ type: 'blockquote', content }]
          : [{ type: 'callout', attrs: { tone }, content }];
    }
    case 'table': {
      if (!Array.isArray(p.rows)) throw new PasteError(`${at} is not complete: “rows” is missing.`);
      const rows = p.rows
        .map((r) => (Array.isArray(r) ? r : Object.values(record(r))).map((c) => line(c, at)))
        .filter((r) => r.length);
      return rows.length
        ? [tableBlock(rows.map((r, i) => r.map((text) => ({ text, head: i === 0 }))))]
        : [];
    }
    case 'code': {
      const text = typeof p.text === 'string' ? p.text : '';
      return text
        ? [{ type: 'codeBlock', attrs: { language: null }, content: [{ type: 'text', text }] }]
        : [];
    }
    case 'line':
      return [{ type: 'horizontalRule' }];
    case 'image': {
      const alt = line(p.alt ?? p.text, at);
      const caption = line(p.caption, at);
      const had = before.find(
        (b) => b.type === 'image' && b.attrs?.path && b.attrs.path === p.picture,
      );
      if (had) {
        return [{ ...had, attrs: { ...had.attrs, alt: alt || had.attrs?.alt, caption } }];
      }
      return [pictureToChoose(alt || 'Picture', caption)];
    }
    case 'embed':
      return embedFor(p.url)
        ? [{ type: 'embed', attrs: { url: String(p.url).trim(), caption: line(p.caption, at) } }]
        : [];
    case 'button': {
      const l = link({ button: p.text ?? p.button ?? p.label, to: p.to ?? p.href });
      return l.href ? [{ type: 'button', attrs: l }] : [];
    }
    case 'cta': {
      const heading = line(p.heading, at);
      return heading
        ? [{ type: 'cta', attrs: { heading, text: line(p.text, at), ...link(p) } }]
        : [];
    }
    case 'faq': {
      const all = questions(p.questions ?? p.items, at);
      return all.length
        ? [{ type: 'faq', attrs: { heading: line(p.heading, at) || 'FAQs', items: all } }]
        : [];
    }
    case 'cards': {
      const had = (a.items as CardItem[] | undefined) ?? [];
      const all = items().map((raw) => {
        const i = record(raw);
        const title = line(i.title ?? i.heading, at);
        return {
          title,
          text: words(i.text ?? i.description, at),
          ...link(i),
          // Its picture stays with a card that keeps its name.
          image: had.find((h) => h.title === title)?.image ?? null,
        } satisfies CardItem;
      });
      const full = all.filter((i) => i.title || i.text);
      return full.length ? [{ type: 'cards', attrs: { layout, items: full } }] : [];
    }
    case 'pricing': {
      if (!p.items && (p.service || a.service)) {
        return [{ type: 'pricing', attrs: { layout, service: p.service ?? a.service, items: [] } }];
      }
      const all = items().map((raw) => {
        const i = record(raw);
        const points = Array.isArray(i.points)
          ? i.points.map((x) => line(x, at)).filter(Boolean)
          : lines(i.points);
        return {
          name: line(i.name ?? i.title, at),
          price: line(i.price, at),
          per: line(i.per, at),
          text: line(i.text, at),
          points: points.join('\n'),
          ...link(i),
          recommended: i.recommended === true,
        } satisfies PriceItem;
      });
      const full = all.filter((i) => i.name);
      return full.length ? [{ type: 'pricing', attrs: { layout, service: '', items: full } }] : [];
    }
    case 'businesses': {
      const count = Math.min(MAX_BUSINESSES, Math.max(1, Math.round(Number(p.count)) || 6));
      return [
        {
          type: 'businesses',
          attrs: { category: '', city: '', ...a, layout, count, hidden: undefined },
        },
      ];
    }
    case 'childPages':
      return [{ type: 'childPages', attrs: { layout, heading: line(p.heading, at) } }];
    case 'listing':
      // Which business it is stands in our own block, not in the answer.
      return a.id ? [{ type: 'listing', attrs: { id: a.id, name: a.name } }] : [];
    default:
      return [{ type: p.type }];
  }
}
