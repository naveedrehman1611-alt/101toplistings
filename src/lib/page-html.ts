import { embedFor, type Block, type CardItem, type FaqItem, type PriceItem } from './blog-content';
import { safeHref } from '@/components/markdown';
import { markdownLink } from './markdown-links';
import {
  PasteError,
  inline,
  listBlock,
  paragraph,
  pictureToChoose,
  tableBlock,
  words,
} from './page-parts';
import { isOwnAddress } from './page-links';
import { isFaqHeading, type Paper } from './page-paste';

/**
 * A page out of pasted HTML. The browser reads the code without running or
 * loading any of it, and only words, lists, tables, questions, cards and prices
 * are taken over; they come out in the website's own look. What is left out is
 * named. Browser only: it needs DOMParser.
 */

/** Never read: code, what frames the page, and what would do something. */
const OUT = new Set(
  'SCRIPT STYLE NAV FOOTER SVG FORM NOSCRIPT OBJECT EMBED TEMPLATE CANVAS INPUT SELECT TEXTAREA LINK META'.split(
    ' ',
  ),
);
const INLINE = new Set(
  'A ABBR B BDI BDO BR CITE CODE DEL DFN EM I INS KBD LABEL MARK Q S SAMP SMALL SPAN STRONG SUB SUP TIME U VAR'.split(
    ' ',
  ),
);
const HEADING = /^H[1-6]$/;
const PRICE = /(?:[$£€₨]|\b(?:USD|GBP|EUR|PKR|Rs\.?))\s?\d/i;

const text = (e: Node | null | undefined) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
const isBlock = (e: Element) => !INLINE.has(e.tagName);
const looksLikeButton = (e: Element) =>
  e.tagName === 'BUTTON' ||
  (e.tagName === 'A' &&
    (/\b(?:btn|button|cta)\b|(?:^|[-_ ])(?:btn|button)/i.test(e.className) ||
      e.getAttribute('role') === 'button'));

export function readHtml(source: string): Paper {
  // Words of two boxes stay two words.
  const doc = new DOMParser().parseFromString(
    source.replace(/<\/(?:li|p|div|h[1-6]|dd|dt|td|th|span|summary)>|<br\s*\/?>/gi, '$& '),
    'text/html',
  );
  const out: Block[] = [];
  const links: Paper['links'] = [];
  const skipped = new Set<string>();
  let title = '';
  let faq: { heading: string; items: FaqItem[] } | null = null;

  /** Words with bold, italic and links. Links to other websites stay in the text. */
  const marked = (node: Node): string => {
    let s = '';
    for (const n of node.childNodes) {
      if (n.nodeType === 3) {
        s += (n.textContent ?? '').replace(/\s+/g, ' ').replace(/[*_[\]`]/g, '');
        continue;
      }
      if (!(n instanceof Element)) continue;
      if (OUT.has(n.tagName) || n.tagName === 'IMG') continue;
      const own = marked(n);
      const t = own.trim();
      if (!t) {
        s += own;
        continue;
      }
      const put = (made: string) =>
        (s += `${/^\s/.test(own) ? ' ' : ''}${made}${/\s$/.test(own) ? ' ' : ''}`);
      if (n.tagName === 'A') {
        const href = (n.getAttribute('href') ?? '').trim();
        const plain = text(n);
        if (/^(?:https?:|mailto:|tel:)/i.test(href) && !isOwnAddress(href)) {
          const safe = safeHref(href);
          put(safe ? markdownLink(plain, safe) : t);
        } else {
          // To a page of this website: laid on the words afterwards, where there is such a page.
          if (href && !href.startsWith('#')) links.push({ words: plain, to: href });
          put(t);
        }
      } else if ((n.tagName === 'B' || n.tagName === 'STRONG') && !/[*[]/.test(t)) put(`**${t}**`);
      else if ((n.tagName === 'I' || n.tagName === 'EM') && !/[*[]/.test(t)) put(`*${t}*`);
      else put(t);
    }
    return s;
  };
  const said = (e: Node) => marked(e).replace(/\s+/g, ' ').trim();

  const closeFaq = () => {
    if (!faq) return;
    const items = faq.items.filter((i) => i.question && i.answer);
    if (items.length) out.push({ type: 'faq', attrs: { heading: faq.heading, items } });
    faq = null;
  };
  const ask = (question: string, answer: string) => {
    faq ??= { heading: 'FAQs', items: [] };
    if (question)
      faq.items.push({ question: question.slice(0, 300), answer: answer.slice(0, 3000) });
  };
  /** Text under a question belongs to its answer. */
  const answering = (t: string) => {
    const last = faq?.items.at(-1);
    if (!last || !t) return false;
    last.answer = [last.answer, t].filter(Boolean).join('\n');
    return true;
  };
  const add = (b: Block) => {
    closeFaq();
    out.push(b);
  };
  const put = (e: Element) => {
    const t = said(e);
    if (!t || answering(t)) return;
    add(paragraph(t));
  };
  const button = (e: Element) => {
    const label = text(e).slice(0, 80);
    const href = safeHref((e.getAttribute('href') ?? '').trim());
    if (!label) return;
    if (href && !href.startsWith('#')) add({ type: 'button', attrs: { label, href } });
    else skipped.add(`the button “${label.slice(0, 40)}”, which leads nowhere`);
  };

  const heads = (e: Element) => [...e.querySelectorAll('h1,h2,h3,h4,h5,h6')];
  /** Boxes that look alike, each with one small heading: cards, or prices. */
  const boxes = (e: Element): boolean => {
    const c = [...e.children].filter((x) => !OUT.has(x.tagName));
    if (faq || c.length < 2) return false;
    const alike = c.every((x) => {
      const h = heads(x);
      return (
        h.length === 1 && !/^H[12]$/.test(h[0].tagName) && x !== h[0] && !x.querySelector('details')
      );
    });
    if (!alike) return false;
    const link = (x: Element) => {
      const a =
        [...x.querySelectorAll('a[href]')].find(looksLikeButton) ?? x.querySelector('a[href]');
      const href = safeHref((a?.getAttribute('href') ?? '').trim());
      const label = text(a).slice(0, 80);
      return href && label && !href.startsWith('#') ? { label, href } : { label: '', href: '' };
    };
    if (c.every((x) => PRICE.test(text(x)))) {
      const items = c.map((x): PriceItem => {
        const l = link(x);
        const points = [...x.querySelectorAll('li')].map(text).filter(Boolean);
        const copy = x.cloneNode(true) as Element;
        const name = text(heads(copy)[0]);
        copy.querySelectorAll('h1,h2,h3,h4,h5,h6,ul,ol,button,a').forEach((y) => y.remove());
        const at = [...copy.querySelectorAll('*')].filter((y) => PRICE.test(text(y))).at(-1);
        // "$499 / month" in one box, or the price and its time in two.
        const whole = text(at ?? copy);
        const price = new RegExp(`${PRICE.source}[\\d.,]*\\+?`, 'i').exec(whole)?.[0].trim() ?? '';
        const per = whole.slice(whole.indexOf(price) + price.length).trim();
        at?.remove();
        return {
          name,
          price,
          per: per.length <= 30 ? per.replace(/^[/\s]+/, '') : '',
          text: [per.length > 30 ? per : '', at ? text(copy) : ''].filter(Boolean).join(' '),
          points: points.join('\n'),
          ...l,
          recommended: /\b(?:popular|recommended|best value)\b/i.test(`${x.className} ${text(x)}`),
        };
      });
      add({ type: 'pricing', attrs: { layout: 'grid', service: '', items } });
      return true;
    }
    const items = c.map((x): CardItem => {
      const l = link(x);
      const title = text(heads(x)[0]);
      const copy = x.cloneNode(true) as Element;
      copy.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach((y) => y.remove());
      copy.querySelectorAll('a,button').forEach((y) => {
        if (looksLikeButton(y) || text(y) === l.label) y.remove();
      });
      return { title, text: text(copy), ...l, image: null };
    });
    add({ type: 'cards', attrs: { layout: 'grid', items } });
    if (c.some((x) => x.querySelector('img'))) skipped.add('the pictures of the cards');
    return true;
  };

  const visit = (e: Element): void => {
    const tag = e.tagName;
    if (OUT.has(tag) || e.hasAttribute('hidden')) return;
    if (HEADING.test(tag)) {
      const t = text(e);
      if (!t) return;
      const level = Number(tag[1]);
      if (level === 1 && !title) return void (title = t);
      if (level <= 2) {
        closeFaq();
        if (isFaqHeading(t)) faq = { heading: t, items: [] };
        else add({ type: 'heading', attrs: { level: 2 }, content: inline(said(e)) });
        return;
      }
      if (faq) return ask(t, '');
      return add({
        type: 'heading',
        attrs: { level: Math.min(4, level) },
        content: inline(said(e)),
      });
    }
    switch (tag) {
      case 'DETAILS': {
        const summary = e.querySelector('summary');
        const q = text(summary);
        summary?.remove();
        return ask(q, said(e));
      }
      case 'DL': {
        const pairs = [...e.querySelectorAll('dt')].map((dt) => ({
          q: text(dt),
          a: dt.nextElementSibling?.tagName === 'DD' ? said(dt.nextElementSibling) : '',
        }));
        for (const p of pairs) ask(p.q, p.a);
        return;
      }
      case 'P':
        // A paragraph that is only a picture or only a button.
        if (!text(e) || [...e.children].some(looksLikeButton)) break;
        return put(e);
      case 'BLOCKQUOTE': {
        const t = said(e);
        if (t && !answering(t)) add({ type: 'blockquote', content: [paragraph(t)] });
        return;
      }
      case 'UL':
      case 'OL': {
        if (boxes(e)) return;
        const items = [...e.children]
          .filter((x) => x.tagName === 'LI')
          .map(said)
          .filter(Boolean);
        if (!items.length || answering(items.map((i) => `- ${i}`).join('\n'))) return;
        return add(listBlock(items, tag === 'OL'));
      }
      case 'TABLE': {
        const rows = [...(e as HTMLTableElement).rows]
          .map((r) => [...r.cells].map((c) => ({ text: said(c), head: c.tagName === 'TH' })))
          .filter((r) => r.length);
        if (rows.length) add(tableBlock(rows));
        return;
      }
      case 'PRE': {
        const code = (e.textContent ?? '').trim();
        if (code)
          add({
            type: 'codeBlock',
            attrs: { language: null },
            content: [{ type: 'text', text: code }],
          });
        return;
      }
      case 'HR':
        return;
      case 'FIGURE': {
        const img = e.querySelector('img');
        if (!img) break;
        return add(
          pictureToChoose(img.alt.trim() || 'Picture', text(e.querySelector('figcaption'))),
        );
      }
      case 'IMG':
        return add(pictureToChoose((e as HTMLImageElement).alt.trim() || 'Picture'));
      case 'IFRAME':
      case 'VIDEO':
      case 'AUDIO': {
        const src = (e.getAttribute('src') ?? '').replace(/^\/\//, 'https://');
        if (embedFor(src)) add({ type: 'embed', attrs: { url: src, caption: '' } });
        else
          skipped.add(tag === 'IFRAME' ? 'a frame from another website' : 'a video or sound file');
        return;
      }
    }
    if (looksLikeButton(e)) return button(e);
    if (boxes(e)) return;
    // Loose words between boxes, and a box that holds nothing but words.
    let run: Node[] = [];
    const flush = () => {
      if (!run.length) return;
      const box = doc.createElement('p');
      for (const n of run) box.append(n.cloneNode(true));
      run = [];
      put(box);
    };
    for (const n of [...e.childNodes]) {
      if (
        n instanceof Element &&
        (isBlock(n) || looksLikeButton(n) || n.querySelector('img,h1,h2,h3,h4,h5,h6,p,ul,ol,div'))
      ) {
        flush();
        visit(n);
      } else if (n.nodeType === 3 || n instanceof Element) run.push(n);
    }
    flush();
  };

  // ----- What the head says -----

  const schema: Record<string, unknown>[] = [];
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try {
      const value = JSON.parse(s.textContent ?? '') as Record<string, unknown>;
      const all = [value['@graph'] ?? value].flat() as Record<string, unknown>[];
      // The page writes these itself.
      schema.push(
        ...all.filter(
          (x) => !/^(?:FAQPage|BreadcrumbList|WebPage|Question)$/.test(String(x?.['@type'])),
        ),
      );
    } catch {
      skipped.add('its schema, which has a mistake');
    }
  });
  const seoTitle = words(doc.querySelector('title')?.textContent ?? '', 'The title').replace(
    /\s+/g,
    ' ',
  );
  const description =
    doc.querySelector<HTMLMetaElement>('meta[name="description" i]')?.content ?? '';
  if (doc.querySelector('style, link[rel~="stylesheet"], [style]')) skipped.add('its own design');
  if (doc.querySelector('script:not([type="application/ld+json"])')) skipped.add('scripts');
  if (doc.querySelector('form')) skipped.add('a form');
  if (doc.querySelector('svg, canvas')) skipped.add('drawings');
  if (doc.body.querySelector('nav, footer')) skipped.add('its menu and footer');

  visit(doc.body);
  closeFaq();
  if (!out.length) throw new PasteError('No text of a page was found in this code.');

  return {
    title: title || seoTitle.split(/\s[|–—-]\s/)[0].trim(),
    seo_title: seoTitle,
    seo_description: description.replace(/\s+/g, ' ').trim(),
    schema: schema.length
      ? JSON.stringify(
          schema.length > 1
            ? {
                '@context': 'https://schema.org',
                '@graph': schema.map((x) => ({ ...x, '@context': undefined })),
              }
            : { '@context': 'https://schema.org', ...schema[0] },
          null,
          2,
        )
      : '',
    blocks: out,
    links,
    skipped: [...skipped],
  };
}
