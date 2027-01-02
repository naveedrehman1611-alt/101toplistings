import { safeHref } from '@/components/markdown';
import { slugify } from './form-data';
import { findLinks } from './markdown-links';

/**
 * The blog editor's article: a tree of blocks kept as JSON in
 * blog_posts.content, never as HTML. The browser's editor writes it, but
 * nothing it sends is trusted: parseContent rebuilds the tree from the blocks,
 * marks, links and embed sites listed here and drops everything else, so a
 * page can only ever render what this file knows. Pure functions, safe on
 * server and client.
 */

export type Mark = { type: string; attrs?: Record<string, unknown> };
export type Block = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: Block[];
  marks?: Mark[];
  text?: string;
};
export type Doc = { type: 'doc'; content: Block[] };

export type ImageAttrs = {
  id: string;
  path: string;
  alt: string;
  caption: string;
  width: number | null;
  height: number | null;
  size: ImageSize;
};
export type FaqItem = { question: string; answer: string };

/** Blocks that show several boxes stand in a grid, or one under the other. */
export const LAYOUTS = ['grid', 'list'] as const;
export type Layout = (typeof LAYOUTS)[number];
export type CardImage = Pick<ImageAttrs, 'id' | 'path' | 'alt' | 'width' | 'height'>;
export type CardItem = {
  title: string;
  text: string;
  label: string;
  href: string;
  image: CardImage | null;
};
export type PriceItem = {
  name: string;
  price: string;
  per: string;
  text: string;
  /** One point on each line. */
  points: string;
  label: string;
  href: string;
  recommended: boolean;
};
/** The most businesses one block shows. */
export const MAX_BUSINESSES = 12;

export const IMAGE_SIZES = ['full', 'medium', 'small'] as const;
export type ImageSize = (typeof IMAGE_SIZES)[number];
export const CALLOUT_TONES = ['tip', 'info', 'warning'] as const;
export type CalloutTone = (typeof CALLOUT_TONES)[number];

/** Text colours on offer; each reads at 4.5:1 or better on the white page. */
export const TEXT_COLOURS = [
  { name: 'Green', value: '#0c8226' },
  { name: 'Blue', value: '#1565c0' },
  { name: 'Red', value: '#b91c1c' },
  { name: 'Orange', value: '#b45309' },
  { name: 'Purple', value: '#6d28d9' },
  { name: 'Grey', value: '#64748b' },
];

const COLOURS = new Set(TEXT_COLOURS.map((c) => c.value));
const ALIGN = new Set(['left', 'center', 'right']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** More than any real article; a guard against a request built to exhaust the server. */
const MAX_DEPTH = 14;
const MAX_NODES = 20_000;
export const MAX_CONTENT_CHARS = 1_000_000;

export class ContentError extends Error {}

// ---------------------------------------------------------------------------
// Embeds
// ---------------------------------------------------------------------------

export type EmbedKind = 'video' | 'audio' | 'social';
export type Embed = {
  provider: string;
  kind: EmbedKind;
  /** The iframe's address, or the file's own for an <audio> player. */
  src: string;
  /** "16/9" for a video, or a fixed height in pixels. */
  height: number | null;
};

/**
 * The player for a pasted link, or null when the site is not one of ours. Only
 * https addresses, and the frame's own address is built from the id found in
 * the link, never from the link itself.
 */
export function embedFor(raw: unknown): Embed | null {
  if (typeof raw !== 'string' || raw.length > 1000) return null;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m|mobile)\./, '');
  const path = u.pathname;
  const video = (provider: string, src: string): Embed => ({
    provider,
    kind: 'video',
    src,
    height: null,
  });
  const social = (provider: string, src: string, height: number): Embed => ({
    provider,
    kind: 'social',
    src,
    height,
  });

  if (host === 'youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
    const id =
      host === 'youtu.be'
        ? path.slice(1).split('/')[0]
        : path === '/watch'
          ? u.searchParams.get('v')
          : /^\/(?:shorts|embed|live)\/([^/]+)/.exec(path)?.[1];
    return id && /^[\w-]{11}$/.test(id)
      ? video('YouTube', `https://www.youtube-nocookie.com/embed/${id}`)
      : null;
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = /^\/(?:video\/|channels\/[\w-]+\/)?(\d{5,12})(?:\/([0-9a-f]{6,20}))?\/?$/.exec(path);
    const hash = m?.[2] ?? u.searchParams.get('h');
    return m
      ? video(
          'Vimeo',
          `https://player.vimeo.com/video/${m[1]}?dnt=1${hash && /^[0-9a-f]+$/.test(hash) ? `&h=${hash}` : ''}`,
        )
      : null;
  }
  if (host === 'x.com' || host === 'twitter.com') {
    const id = /^\/(?:\w{1,20}|i\/web)\/status\/(\d{5,25})/.exec(path)?.[1];
    return id
      ? social('X', `https://platform.twitter.com/embed/Tweet.html?id=${id}&dnt=true`, 560)
      : null;
  }
  if (host === 'instagram.com') {
    const m = /^\/(?:[\w.]+\/)?(p|reel|tv)\/([\w-]{5,40})/.exec(path);
    return m
      ? social('Instagram', `https://www.instagram.com/${m[1]}/${m[2]}/embed/captioned/`, 680)
      : null;
  }
  if (host === 'facebook.com') {
    const isVideo = /\/(videos|watch|reel)\b/.test(path);
    const isPost = isVideo || /\/(posts|photos?|permalink\.php|story\.php|share)\b/.test(path);
    if (!isPost) return null;
    const href = encodeURIComponent(`https://www.facebook.com${path}${u.search}`);
    return isVideo
      ? video('Facebook', `https://www.facebook.com/plugins/video.php?href=${href}&show_text=false`)
      : social(
          'Facebook',
          `https://www.facebook.com/plugins/post.php?href=${href}&show_text=true&width=500`,
          600,
        );
  }
  if (host === 'linkedin.com') {
    const m =
      /urn:li:(activity|share|ugcPost):(\d{10,25})/.exec(decodeURIComponentSafe(path)) ??
      /-(activity|share|ugcPost)-(\d{10,25})/.exec(path);
    return m
      ? social('LinkedIn', `https://www.linkedin.com/embed/feed/update/urn:li:${m[1]}:${m[2]}`, 600)
      : null;
  }
  if (host === 'open.spotify.com') {
    const m = /^\/(?:intl-\w+\/|embed\/)?(track|episode|show|album|playlist)\/(\w{10,40})/.exec(
      path,
    );
    return m
      ? {
          provider: 'Spotify',
          kind: 'audio',
          src: `https://open.spotify.com/embed/${m[1]}/${m[2]}`,
          height: 152,
        }
      : null;
  }
  if (host === 'soundcloud.com' && /^\/[\w-]+\/[\w-]+/.test(path)) {
    return {
      provider: 'SoundCloud',
      kind: 'audio',
      src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(`https://soundcloud.com${path}`)}`,
      height: 166,
    };
  }
  if (/\.(mp3|m4a|ogg|wav)$/i.test(path)) {
    return { provider: 'Audio', kind: 'audio', src: u.href, height: null };
  }
  return null;
}

function decodeURIComponentSafe(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** What to say when a link is refused. */
export const EMBED_HELP: Record<EmbedKind, string> = {
  video: 'Paste a YouTube, Vimeo or Facebook video link starting with https://.',
  audio: 'Paste a Spotify or SoundCloud link, or an https:// link ending in .mp3.',
  social: 'Paste the https:// link of a post on X, Instagram, Facebook or LinkedIn.',
};

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const oneOf = <T extends string>(v: unknown, list: readonly T[]): T =>
  list.includes(v as T) ? (v as T) : list[0];
const size = (v: unknown) =>
  typeof v === 'number' && Number.isInteger(v) && v > 0 && v < 20_000 ? v : null;
const span = (v: unknown) =>
  typeof v === 'number' && Number.isInteger(v) && v > 1 && v <= 50 ? v : 1;

const SIMPLE_MARKS = new Set(['bold', 'italic', 'underline', 'strike', 'code']);
/** Blocks made of other blocks, and what each may hold directly. */
const CONTAINERS: Record<string, string[] | null> = {
  bulletList: ['listItem'],
  orderedList: ['listItem'],
  listItem: null,
  blockquote: null,
  callout: null,
  table: ['tableRow'],
  tableRow: ['tableCell', 'tableHeader'],
  tableCell: null,
  tableHeader: null,
};
/** Only ever inside their own parent. */
const PARTS = new Set(['listItem', 'tableRow', 'tableCell', 'tableHeader']);

function cleanMarks(marks: unknown): Mark[] | undefined {
  if (!Array.isArray(marks)) return undefined;
  const out: Mark[] = [];
  for (const m of marks.slice(0, 10) as Mark[]) {
    if (!m || typeof m !== 'object') continue;
    if (SIMPLE_MARKS.has(m.type)) out.push({ type: m.type });
    else if (m.type === 'link') {
      const href = typeof m.attrs?.href === 'string' ? safeHref(m.attrs.href.trim()) : null;
      if (href) out.push({ type: 'link', attrs: { href } });
    } else if (m.type === 'textStyle') {
      const color = String(m.attrs?.color ?? '').toLowerCase();
      if (COLOURS.has(color)) out.push({ type: 'textStyle', attrs: { color } });
    }
  }
  return out.length ? out : undefined;
}

/**
 * The article rebuilt from allowed blocks only. Throws ContentError when the
 * input is not an article at all; an unknown block inside one is dropped.
 */
export function parseContent(input: unknown): Doc {
  let raw = input;
  if (typeof raw === 'string') {
    if (raw.length > MAX_CONTENT_CHARS) throw new ContentError('This article is too long to save.');
    try {
      raw = JSON.parse(raw);
    } catch {
      throw new ContentError('The article could not be read. Reload the page and try again.');
    }
  }
  if (!raw || typeof raw !== 'object' || (raw as Block).type !== 'doc') {
    throw new ContentError('The article could not be read. Reload the page and try again.');
  }
  let nodes = 0;

  const inline = (list: unknown): Block[] => {
    if (!Array.isArray(list)) return [];
    return list.flatMap((n: Block): Block[] => {
      if (!n || typeof n !== 'object') return [];
      if (++nodes > MAX_NODES) throw new ContentError('This article is too long to save.');
      if (n.type === 'hardBreak') return [{ type: 'hardBreak' }];
      if (n.type !== 'text' || typeof n.text !== 'string' || !n.text) return [];
      const marks = cleanMarks(n.marks);
      return [{ type: 'text', text: n.text, ...(marks ? { marks } : {}) }];
    });
  };

  const blocks = (list: unknown, depth: number, allowed: string[] | null): Block[] => {
    if (!Array.isArray(list)) return [];
    if (depth > MAX_DEPTH) throw new ContentError('Blocks are nested too deeply to save.');
    return list.flatMap((n: Block): Block[] => {
      if (!n || typeof n !== 'object' || typeof n.type !== 'string') return [];
      if (++nodes > MAX_NODES) throw new ContentError('This article is too long to save.');
      if (allowed ? !allowed.includes(n.type) : PARTS.has(n.type)) return [];
      const a = n.attrs ?? {};
      const align =
        ALIGN.has(String(a.textAlign)) && a.textAlign !== 'left'
          ? { textAlign: a.textAlign }
          : null;

      if (Object.hasOwn(CONTAINERS, n.type)) {
        const content = blocks(n.content, depth + 1, CONTAINERS[n.type]);
        // The editor cannot open an empty container; a cell keeps its place in the row.
        if (!content.length) {
          if (n.type !== 'tableCell' && n.type !== 'tableHeader') return [];
          content.push({ type: 'paragraph' });
        }
        if (n.type === 'listItem' && content[0].type !== 'paragraph') {
          content.unshift({ type: 'paragraph' });
        }
        const attrs =
          n.type === 'orderedList' && size(a.start) && a.start !== 1
            ? { start: a.start }
            : n.type === 'callout'
              ? { tone: oneOf(a.tone, CALLOUT_TONES) }
              : n.type === 'tableCell' || n.type === 'tableHeader'
                ? { colspan: span(a.colspan), rowspan: span(a.rowspan) }
                : null;
        return [{ type: n.type, ...(attrs ? { attrs } : {}), content }];
      }

      switch (n.type) {
        case 'paragraph': {
          const content = inline(n.content);
          return [
            {
              type: 'paragraph',
              ...(align ? { attrs: align } : {}),
              ...(content.length ? { content } : {}),
            },
          ];
        }
        case 'heading': {
          const content = inline(n.content);
          if (!content.length) return [];
          // The post title is the page's only h1.
          const level = a.level === 3 || a.level === 4 ? a.level : 2;
          return [{ type: 'heading', attrs: { level, ...align }, content }];
        }
        case 'codeBlock': {
          const code = inline(n.content)
            .map((t) => t.text ?? '\n')
            .join('');
          const language = /^[a-z0-9+#-]{1,20}$/.test(String(a.language)) ? a.language : null;
          return [
            {
              type: 'codeBlock',
              attrs: { language },
              ...(code ? { content: [{ type: 'text', text: code }] } : {}),
            },
          ];
        }
        case 'horizontalRule':
        case 'newsletter':
        case 'authorBio':
          return [{ type: n.type }];
        case 'image': {
          const chosen = UUID.test(String(a.id));
          // A picture a pasted page asks for keeps its place until one is chosen.
          if (!chosen && (a.id || !str(a.alt, 300))) return [];
          return [
            {
              type: 'image',
              attrs: {
                id: chosen ? String(a.id) : '',
                path: chosen ? str(a.path, 300) : '',
                alt: str(a.alt, 300),
                caption: str(a.caption, 300),
                width: chosen ? size(a.width) : null,
                height: chosen ? size(a.height) : null,
                size: oneOf(a.size, IMAGE_SIZES),
              } satisfies ImageAttrs,
            },
          ];
        }
        case 'embed':
          return embedFor(a.url)
            ? [
                {
                  type: 'embed',
                  attrs: { url: String(a.url).trim(), caption: str(a.caption, 300) },
                },
              ]
            : [];
        case 'listing':
          return UUID.test(String(a.id))
            ? [{ type: 'listing', attrs: { id: String(a.id), name: str(a.name, 200) } }]
            : [];
        case 'button': {
          const label = str(a.label, 80);
          const href = safeHref(str(a.href, 500));
          return label && href ? [{ type: 'button', attrs: { label, href } }] : [];
        }
        case 'cta': {
          const heading = str(a.heading, 160);
          const label = str(a.label, 80);
          const href = safeHref(str(a.href, 500));
          return heading
            ? [
                {
                  type: 'cta',
                  attrs: {
                    heading,
                    text: str(a.text, 400),
                    label: href ? label : '',
                    href: label && href ? href : '',
                  },
                },
              ]
            : [];
        }
        case 'faq': {
          const heading = str(a.heading, 160);
          const items = objects<FaqItem>(a.items)
            .map((i) => ({ question: str(i.question, 300), answer: str(i.answer, 3000) }))
            // Half of a question is kept for whoever is still writing it; see fullFaq.
            .filter((i) => i.question || i.answer);
          return items.length
            ? [{ type: 'faq', attrs: { ...(heading ? { heading } : {}), items } }]
            : [];
        }
        case 'cards': {
          const items = objects<CardItem>(a.items)
            .map((i) => {
              const href = safeHref(str(i.href, 500));
              const label = str(i.label, 80);
              return {
                title: str(i.title, 160),
                text: str(i.text, 1000),
                label: href ? label : '',
                href: href ?? '',
                image: cardImage(i.image),
              } satisfies CardItem;
            })
            .filter((i) => i.title || i.text);
          return items.length
            ? [{ type: 'cards', attrs: { layout: oneOf(a.layout, LAYOUTS), items } }]
            : [];
        }
        case 'pricing': {
          const service = /^[a-z0-9-]{1,80}$/.test(String(a.service)) ? String(a.service) : '';
          const items = objects<PriceItem>(a.items)
            .map((i) => {
              const href = safeHref(str(i.href, 500));
              return {
                name: str(i.name, 120),
                price: str(i.price, 60),
                per: str(i.per, 60),
                text: str(i.text, 600),
                points: str(i.points, 2000),
                label: href ? str(i.label, 80) : '',
                href: href ?? '',
                recommended: i.recommended === true,
              } satisfies PriceItem;
            })
            .filter((i) => i.name);
          return items.length || service
            ? [
                {
                  type: 'pricing',
                  attrs: { layout: oneOf(a.layout, LAYOUTS), service, items: service ? [] : items },
                },
              ]
            : [];
        }
        case 'businesses': {
          const count = size(a.count) ?? 6;
          return [
            {
              type: 'businesses',
              attrs: {
                layout: oneOf(a.layout, LAYOUTS),
                category: UUID.test(String(a.category)) ? String(a.category) : '',
                city: UUID.test(String(a.city)) ? String(a.city) : '',
                count: Math.min(count, MAX_BUSINESSES),
              },
            },
          ];
        }
        case 'childPages':
          return [
            {
              type: 'childPages',
              attrs: { layout: oneOf(a.layout, LAYOUTS), heading: str(a.heading, 160) },
            },
          ];
        default:
          return [];
      }
    });
  };

  const content = (Array.isArray((raw as Block).content) ? (raw as Block).content! : []).flatMap(
    (n) =>
      blocks([n], 0, null).map((b) =>
        // Switched off: it keeps its place and its words, and the page leaves it out.
        n.attrs?.hidden === true ? { ...b, attrs: { ...b.attrs, hidden: true } } : b,
      ),
  );
  // The editor keeps an empty line after the last block; it is not part of the article.
  while (content.length && isEmptyParagraph(content[content.length - 1])) content.pop();
  return { type: 'doc', content };
}

/** The objects in a list, however the list was made. */
const objects = <T extends object>(v: unknown): Partial<T>[] =>
  Array.isArray(v) ? v.filter((i) => i && typeof i === 'object') : [];

function cardImage(v: unknown): CardImage | null {
  const i = v as CardImage | null;
  if (!i || typeof i !== 'object' || !UUID.test(String(i.id))) return null;
  return {
    id: String(i.id),
    path: str(i.path, 300),
    alt: str(i.alt, 300),
    width: size(i.width),
    height: size(i.height),
  };
}

const isEmptyParagraph = (b: Block) => b.type === 'paragraph' && !b.content?.length;

/** The questions of an FAQ block that have both their halves: the ones a visitor sees. */
export const fullFaq = (b: Block): FaqItem[] =>
  ((b.attrs?.items as FaqItem[] | undefined) ?? []).filter(
    (i) => i.question?.trim() && i.answer?.trim(),
  );

/**
 * Things parseContent would drop from what is on screen, so the editor can say
 * so. A page may be saved with a question half written; a post may not.
 */
export function unfinished(doc: Doc, halfFaq = false): string | null {
  for (const b of walk(doc)) {
    const a = b.attrs ?? {};
    if (b.type === 'button' && (!str(a.label, 80) || !safeHref(str(a.href, 500)))) {
      return 'A button needs its words and a link.';
    }
    if (b.type === 'cta') {
      if (!str(a.heading, 160)) return 'A CTA box needs a heading.';
      if (str(a.label, 80) ? !safeHref(str(a.href, 500)) : str(a.href, 500)) {
        return 'The button in a CTA box needs both its words and a link.';
      }
    }
    if (
      b.type === 'faq' &&
      !halfFaq &&
      !(a.items as FaqItem[] | undefined)?.every((i) => str(i.question, 300) && str(i.answer, 3000))
    ) {
      return 'Every question in an FAQ needs a question and an answer.';
    }
    if (b.type === 'cards') {
      for (const i of (a.items as CardItem[] | undefined) ?? []) {
        if (!str(i.title, 160) && !str(i.text, 1000)) return 'Every card needs a title or text.';
        if (str(i.href, 500) && !safeHref(str(i.href, 500))) {
          return `The link on the card “${str(i.title, 60)}” is not an address.`;
        }
        if (str(i.label, 80) && !str(i.href, 500)) {
          return `The button on the card “${str(i.title, 60)}” needs a link.`;
        }
      }
    }
    if (b.type === 'pricing' && !a.service) {
      for (const i of (a.items as PriceItem[] | undefined) ?? []) {
        if (!str(i.name, 120)) return 'Every pricing card needs a name.';
        if (str(i.label, 80) ? !safeHref(str(i.href, 500)) : str(i.href, 500)) {
          return `The button on the pricing card “${str(i.name, 60)}” needs both its words and a link.`;
        }
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Reading an article
// ---------------------------------------------------------------------------

export function* walk(node: Doc | Block): Generator<Block> {
  for (const child of node.content ?? []) {
    yield child;
    yield* walk(child);
  }
}

/** The words directly inside one heading or paragraph. */
export function inlineText(block: Block): string {
  return (block.content ?? []).map((n) => (n.type === 'hardBreak' ? ' ' : (n.text ?? ''))).join('');
}

/** The article without the blocks that are switched off. */
export function shownContent(doc: Doc): Doc {
  return { type: 'doc', content: doc.content.filter((b) => b.attrs?.hidden !== true) };
}

/** Everything a visitor reads, a blank line between blocks. */
export function contentText(doc: Doc): string {
  const out: string[] = [];
  for (const b of walk(shownContent(doc))) {
    const a = b.attrs ?? {};
    if (b.type === 'paragraph' || b.type === 'heading' || b.type === 'codeBlock') {
      out.push(inlineText(b));
    } else if (b.type === 'image' || b.type === 'embed') out.push(String(a.caption ?? ''));
    else if (b.type === 'button') out.push(String(a.label ?? ''));
    else if (b.type === 'cta') out.push(`${a.heading ?? ''}\n\n${a.text ?? ''}`);
    else if (b.type === 'faq') {
      const items = fullFaq(b);
      if (items.length) out.push(String(a.heading ?? ''));
      for (const i of items) out.push(i.question, i.answer);
    } else if (b.type === 'cards') {
      for (const i of (a.items as CardItem[]) ?? []) out.push(i.title, i.text, i.label);
    } else if (b.type === 'pricing') {
      for (const i of (a.items as PriceItem[]) ?? []) {
        out.push(i.name, `${i.price} ${i.per}`, i.text, i.points, i.label);
      }
    } else if (b.type === 'childPages') out.push(String(a.heading ?? ''));
  }
  return out.filter((t) => t.trim()).join('\n\n');
}

export type TocEntry = { id: string; text: string; level: number };

/**
 * Ids for headings, made from their text: a repeat gets "-2", "-3"… so every
 * link in the table of contents has a place of its own.
 */
export function headingIds(headings: { text: string; level: number }[]): TocEntry[] {
  const used = new Set<string>();
  return headings.map(({ text, level }) => {
    // Text without a Latin letter or digit (Urdu, say) has no slug of its own.
    const base = slugify(text) || 'section';
    let id = base;
    for (let i = 2; used.has(id); i++) id = `${base}-${i}`;
    used.add(id);
    return { id, text: text.trim(), level };
  });
}

/** The heading a block starts with: its own text, or the title over an FAQ or a list of pages. */
export function headingOf(b: Block): { text: string; level: number } | null {
  if (b.attrs?.hidden === true) return null;
  if (b.type === 'heading') {
    return { text: inlineText(b), level: Number(b.attrs?.level) || 2 };
  }
  const own =
    b.type === 'childPages' || (b.type === 'faq' && fullFaq(b).length)
      ? str(b.attrs?.heading, 160)
      : '';
  return own ? { text: own, level: 2 } : null;
}

/** Top-level headings; one inside a quote or a table cell is not a section. */
export function tableOfContents(doc: Doc): TocEntry[] {
  return headingIds(doc.content.flatMap((b) => headingOf(b) ?? []));
}

export function mediaIds(doc: Doc): string[] {
  const ids = [...walk(doc)].flatMap((b) =>
    b.type === 'image'
      ? String(b.attrs?.id || '') || []
      : b.type === 'cards'
        ? ((b.attrs?.items as CardItem[]) ?? []).flatMap((i) => i.image?.id ?? [])
        : [],
  );
  return [...new Set(ids)];
}

export function listingIds(doc: Doc): string[] {
  const ids = [...walk(doc)].filter((b) => b.type === 'listing').map((b) => String(b.attrs?.id));
  return [...new Set(ids)];
}

/** Every link in the article: in the text, on buttons and in FAQ answers. */
export function contentLinks(doc: Doc): string[] {
  const out: string[] = [];
  let last: string | null = null;
  for (const b of walk(doc)) {
    const href = b.marks?.find((m) => m.type === 'link')?.attrs?.href;
    // One link with a bold word inside is several text nodes.
    if (b.type === 'text') {
      if (typeof href === 'string' && href !== last) out.push(href);
      last = typeof href === 'string' ? href : null;
      continue;
    }
    last = null;
    if ((b.type === 'button' || b.type === 'cta') && b.attrs?.href) out.push(String(b.attrs.href));
    if (b.type === 'faq') {
      for (const i of (b.attrs?.items as FaqItem[]) ?? []) {
        out.push(...findLinks(i.answer).map((l) => l.href));
      }
    }
    if (b.type === 'cards' || b.type === 'pricing') {
      for (const i of (b.attrs?.items as { href: string }[]) ?? []) if (i.href) out.push(i.href);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Opening a post written before the new editor
// ---------------------------------------------------------------------------

const HEADING = /^(#{1,3})\s+(.*)$/;
const BULLET = /^\s*[-*+]\s+(.*)$/;
const NUMBERED = /^\s*(\d{1,9})[.)]\s+(.*)$/;
// The same inline shapes components/markdown.tsx renders.
const INLINE =
  /\[([^\]\n]+)\]\(\s*((?:[^()\s]|\([^()\s]*\))+)\s*\)|\*\*(.{1,500}?)\*\*|__(.{1,500}?)__|\*(?!\s)(.{1,500}?)\*|(?<![A-Za-z0-9])_(?!\s)(.{1,500}?)_(?![A-Za-z0-9])/;

function markdownInline(text: string, marks: Mark[] = []): Block[] {
  const out: Block[] = [];
  const push = (t: string) => {
    if (t) out.push({ type: 'text', text: t, ...(marks.length ? { marks } : {}) });
  };
  const add = (m: Mark) => (marks.some((x) => x.type === m.type) ? marks : [...marks, m]);
  let rest = text;
  for (let m = INLINE.exec(rest); m; m = INLINE.exec(rest)) {
    push(rest.slice(0, m.index));
    const [whole, label, href, strong, strong2, em, em2] = m;
    if (label !== undefined) {
      const safe = safeHref(href);
      out.push(
        ...markdownInline(label, safe ? add({ type: 'link', attrs: { href: safe } }) : marks),
      );
    } else if (strong !== undefined || strong2 !== undefined) {
      out.push(...markdownInline(strong ?? strong2, add({ type: 'bold' })));
    } else out.push(...markdownInline(em ?? em2, add({ type: 'italic' })));
    rest = rest.slice(m.index + whole.length);
  }
  push(rest);
  return out;
}

/** An old post's markdown as blocks, reading it exactly as <Markdown> shows it. */
export function markdownToBlocks(source: string): Doc {
  const content: Block[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (para.length) content.push({ type: 'paragraph', content: markdownInline(para.join(' ')) });
    if (list) {
      content.push({
        type: list.ordered ? 'orderedList' : 'bulletList',
        content: list.items.map((i) => ({
          type: 'listItem',
          content: [{ type: 'paragraph', content: markdownInline(i) }],
        })),
      });
    }
    para = [];
    list = null;
  };
  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const h = HEADING.exec(line);
    if (h) {
      flush();
      content.push({
        type: 'heading',
        attrs: { level: h[1].length === 3 ? 3 : 2 },
        content: markdownInline(h[2]),
      });
      continue;
    }
    const bullet = BULLET.exec(raw);
    const numbered = bullet ? null : NUMBERED.exec(raw);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (para.length || (list && list.ordered !== ordered)) flush();
      list ??= { ordered, items: [] };
      list.items.push((bullet?.[1] ?? numbered?.[2] ?? '').trim());
      continue;
    }
    if (list) {
      if (/^\s/.test(raw)) {
        list.items[list.items.length - 1] += ` ${line}`;
        continue;
      }
      flush();
    }
    para.push(line);
  }
  flush();
  return parseContent({ type: 'doc', content });
}
