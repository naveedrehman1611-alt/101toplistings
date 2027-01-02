import { core, compare, has, meaning, sameText, times, wordCount } from './keywords';
import { isInternalHref } from './markdown-links';
import { PLACES, type PageWords, type Place, type Spot } from './page-words';
import { LEAST_TIMES, type SeoRules } from './seo-rules';

/**
 * What is right and what is not in a page's words for search engines. Pure: the
 * editor runs it while somebody types, the server for the list of pages. It only
 * says what it finds; nothing here stops a save.
 */

export type Check = {
  key: string;
  level: 'bad' | 'warn' | 'ok';
  text: string;
  /** Where "Fix" leads. */
  at?: Spot;
  /** The same in words for Claude or ChatGPT. */
  ask?: string;
  /** It is about the keyword, so the Keywords tab lists it too. */
  keyword?: boolean;
};

/** Every page of the website as far as another page's check needs it. */
export type IndexPage = {
  /** The page's id, its route, or the address of a blog post. */
  id: string;
  kind: 'mine' | 'site' | 'post';
  name: string;
  path: string;
  edit: string;
  title: string;
  description: string;
  keyword: string;
  /** How often its keyword stands on it, and its words; null where nobody counted. */
  times: number | null;
  words: number | null;
  questions: string[];
  /** Live, in Google, and not sent on: it can compete with another page. */
  counted: boolean;
  /** The pages above it, nearest first. */
  above: string[];
  /** The pages whose text links to it. */
  from: string[];
  /** Its own words that other pages may link to it with. */
  words_for_links: string[];
};

/** Two pages that may share a keyword, and the two keywords that was said of. */
export type OkPair = { a: string; b: string; keyword: string };
export type SeoIndex = { pages: IndexPage[]; ok: OkPair[] };

const said = (keyword: string) => keyword.trim().replace(/\s+/g, ' ').toLowerCase();
/** The pair as it is kept: in one order, with both keywords as they are now. */
export function okPair(
  x: { id: string; keyword: string },
  y: { id: string; keyword: string },
): OkPair {
  const [a, b] = x.id < y.id ? [x, y] : [y, x];
  return { a: a.id, b: b.id, keyword: `${said(a.keyword)} | ${said(b.keyword)}` };
}

export type Clash = { page: IndexPage; kind: 'same' | 'near'; fine: boolean };
type Self = { id: string; keyword: string; above: string[] };

/** The pages that aim at the same words as this one. */
export function clashes(self: Self, index: SeoIndex, rules: SeoRules): Clash[] {
  if (!self.keyword.trim()) return [];
  return index.pages.flatMap((page): Clash[] => {
    if (page.id === self.id || !page.counted || !page.keyword) return [];
    const kind = compare(self.keyword, page.keyword);
    if (!kind || !rules.on[kind]) return [];
    // A page inside another one says the same words and one more: that is its place.
    if (kind === 'near' && (self.above.includes(page.id) || page.above.includes(self.id))) {
      return [];
    }
    const pair = okPair(self, page);
    const fine = index.ok.some(
      (o) => o.a === pair.a && o.b === pair.b && o.keyword === pair.keyword,
    );
    return [{ page, kind, fine }];
  });
}

export type ClashPair = { a: IndexPage; b: IndexPage; kind: Clash['kind']; fine: boolean };

/** Every two pages of the website that aim at the same words, the worst first. */
export function clashPairs(index: SeoIndex, rules: SeoRules): ClashPair[] {
  const weight = (p: ClashPair) => (p.fine ? 2 : p.kind === 'same' ? 0 : 1);
  return index.pages
    .flatMap((a) =>
      a.counted
        ? clashes(a, index, rules)
            .filter((c) => a.id < c.page.id)
            .map(({ page, kind, fine }) => ({ a, b: page, kind, fine }))
        : [],
    )
    .sort((x, y) => weight(x) - weight(y));
}

/** The index with a pair marked as fine, or no longer so. */
export const withPair = (index: SeoIndex, pair: OkPair, fine: boolean): SeoIndex => ({
  ...index,
  ok: [...index.ok.filter((o) => o.a !== pair.a || o.b !== pair.b), ...(fine ? [pair] : [])],
});

// ---------------------------------------------------------------------------
// Counting
// ---------------------------------------------------------------------------

/** The first 100 words of the text, whatever stands between its headings. */
export function opening(w: PageWords): string {
  const out: string[] = [];
  let n = 0;
  for (const p of w.pieces) {
    if (p.short || p.place === 'alt' || p.place === 'button') continue;
    const words = p.text.split(/\s+/);
    out.push(words.slice(0, 100 - n).join(' '));
    n += words.length;
    if (n >= 100) break;
  }
  return out.join('\n');
}

export type KeywordCount = {
  /** What is counted: the keyword without the weak words at its edges. */
  core: string;
  total: number;
  words: number;
  per100: number;
  tooMany: boolean;
  /** How many it may be at most on a page this long. */
  most: number;
  places: { place: Place; name: string; count: number }[];
  /** The title, description, address and first 100 words: how often, and whether all its words are there. */
  key: { name: string; count: number; there: boolean }[];
};

const address = (path: string) => path.replace(/[/-]/g, ' ');

export function countKeyword(w: PageWords, rules: SeoRules, keyword = w.keyword): KeywordCount {
  const words = w.pieces.reduce((n, p) => n + wordCount(p.text), 0);
  const places = PLACES.flatMap(([place, name]) => {
    const here = w.pieces.filter((p) => p.place === place);
    return here.length
      ? [{ place, name, count: here.reduce((n, p) => n + times(p.text, keyword), 0) }]
      : [];
  });
  const total = places.reduce((n, p) => n + p.count, 0);
  const per100 = words ? (total / words) * 100 : 0;
  const start = opening(w);
  return {
    core: core(keyword),
    total,
    words,
    per100,
    tooMany: per100 > rules.per100 && total >= LEAST_TIMES,
    most: Math.max(3, Math.floor((words * rules.per100) / 100)),
    places,
    key: [
      ['Meta title', w.title],
      ['Meta description', w.description],
      ...(w.path === '/' ? [] : [['Address', address(w.path)]]),
      ['First 100 words', start],
    ].map(([name, text]) => ({
      name,
      count: times(text, keyword),
      there: has(text, keyword),
    })),
  };
}

// ---------------------------------------------------------------------------
// The checks
// ---------------------------------------------------------------------------

const bare = (href: string) => href.split(/[?#]/)[0].replace(/(.)\/+$/, '$1');
/** The other pages of the website it links to. */
export const linksOut = (w: PageWords) =>
  new Set(
    w.out
      .filter(isInternalHref)
      .map(bare)
      .filter((h) => h !== w.path),
  );

const cut = (t: string, n = 60) => (t.length > n ? `${t.slice(0, n).trimEnd()}…` : t);
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** What the page's own keyword is doing where it does harm. */
function wrongPlaces(w: PageWords, rules: SeoRules, index: SeoIndex, self: Self): Check[] {
  const out: Check[] = [];
  const say = (key: string, text: string, at: Spot, ask: string) =>
    out.push({ key, level: 'warn', text, at, ask, keyword: true });
  const own = w.keyword;
  const name = core(own);

  for (const p of w.pieces) {
    const n = p.short ? 0 : times(p.text, own);
    if (n <= rules.per_paragraph) continue;
    say(
      `paragraph-${out.length}`,
      `“${name}” ${many(n, 'time')} in one paragraph (limit ${rules.per_paragraph}): “${cut(p.text)}”`,
      p.at,
      `Use “${name}” at most ${rules.per_paragraph} times in one paragraph.`,
    );
    if (out.length === 3) break;
  }

  const headings = w.pieces.filter((p) => p.place === 'heading' || p.place === 'h1');
  const withIt = headings.filter((p) => times(p.text, own));
  if (withIt.length > rules.headings && withIt.length > headings.length / 2) {
    say(
      'headings',
      `The keyword is in ${withIt.length} of ${headings.length} headings. Keep it in ${rules.headings}.`,
      withIt.find((p) => p.place === 'heading')?.at ?? withIt[0].at,
      `Too many headings contain “${name}”. Keep it in ${rules.headings} of them.`,
    );
  }
  if (times(w.title, own) > 1) {
    say(
      'title-twice',
      'The keyword stands twice in the meta title.',
      { tab: 'seo', field: 'seo_title' },
      'Use the keyword once in the SEO title.',
    );
  }
  const lent = w.links.find((l) => isInternalHref(l.href) && compare(l.text, own) === 'same');
  if (lent) {
    say(
      'lent',
      `This page’s own keyword, “${lent.text}”, is a link to another page (${lent.href}).`,
      { tab: 'links' },
      `Do not link the words “${lent.text}” to another page.`,
    );
  }

  if (rules.on.other) {
    const mine = meaning(own);
    const others = index.pages.filter(
      (q) =>
        q.id !== w.id &&
        q.counted &&
        core(q.keyword).includes(' ') &&
        !self.above.includes(q.id) &&
        !q.above.includes(w.id),
    );
    const apart = others.filter((q) => !meaning(q.keyword).every((x) => mine.includes(x)));
    const inTitle = apart.find((q) => times(w.title, q.keyword));
    if (inTitle) {
      say(
        'other-title',
        `The meta title also says “${core(inTitle.keyword)}”, the keyword of the page “${inTitle.name}”.`,
        { tab: 'seo', field: 'seo_title' },
        `Take “${core(inTitle.keyword)}” out of the SEO title: ${inTitle.path} is the page for it.`,
      );
    }
    const text = w.pieces
      .filter((p) => p.place !== 'button')
      .map((p) => p.text)
      .join('\n');
    const count = times(text, own);
    const louder = apart
      .filter((q) => !mine.every((x) => meaning(q.keyword).includes(x)))
      .map((q) => ({ q, n: times(text, q.keyword) }))
      .filter((x) => x.n >= 4 && x.n > count)
      .sort((a, b) => b.n - a.n)[0];
    if (louder) {
      const theirs = core(louder.q.keyword);
      say(
        'other-text',
        `“${theirs}” stands here ${many(louder.n, 'time')}, the page’s own keyword ${count}. It is the keyword of the page “${louder.q.name}”: link to that page.`,
        { tab: 'links' },
        `This page says “${theirs}” more often than its own keyword “${name}”. Shift the focus back to “${name}” and link “${theirs}” to ${louder.q.path} once.`,
      );
    }
  }
  return out;
}

export type CheckMore = {
  /** The pages above it, nearest first. */
  above: string[];
  /** How many places lead to it: the header, the footer, other pages. Null where that is not checked. */
  into: number | null;
};

export function checkPage(
  w: PageWords,
  rules: SeoRules,
  index: SeoIndex,
  { above, into }: CheckMore,
): Check[] {
  const out: Check[] = [];
  const add = (c: Check) => out.push(c);
  const good = (key: string, text: string, keyword?: boolean) =>
    add({ key, level: 'ok', text, ...(keyword ? { keyword } : {}) });

  if (w.h1) good('h1', 'One H1 on the page: its title');
  else {
    add({
      key: 'h1',
      level: 'bad',
      text: 'The page has no title, so it has no H1.',
      at: { tab: 'content', field: 'title' },
      ask: 'Write a title for the page in "title".',
    });
  }
  if (w.redirected) {
    good('redirect', 'This page sends its visitors on, so the rest is not checked.');
    return out;
  }
  if (!w.indexed) {
    good('noindex', 'Noindex: this page is kept out of Google, so the rest is not checked.');
    return out;
  }

  // ----- Title and description -----

  const seoTitle: Spot = { tab: 'seo', field: 'seo_title' };
  const seoText: Spot = { tab: 'seo', field: 'seo_description' };
  if (w.titleEmpty) {
    add({
      key: 'title',
      level: 'bad',
      text: 'The meta title is empty. The page title stands in for it.',
      at: seoTitle,
      ask: `Write an SEO title of at most ${rules.title} characters in "seo.title".`,
    });
  } else if (w.title.length > rules.title) {
    add({
      key: 'title',
      level: 'warn',
      text: `The meta title has ${w.title.length} characters, our limit is ${rules.title}. Google cuts a long one off.`,
      at: seoTitle,
      ask: `Shorten the SEO title to ${rules.title} characters or fewer, the brand included.`,
    });
  } else good('title', `Meta title: ${w.title.length} characters`);

  if (w.descriptionEmpty) {
    add({
      key: 'description',
      level: 'bad',
      text: 'The meta description is empty. The start of the page stands in for it.',
      at: seoText,
      ask: `Write a meta description of at most ${rules.description} characters in "seo.description".`,
    });
  } else if (w.description.length > rules.description) {
    add({
      key: 'description',
      level: 'warn',
      text: `The meta description has ${w.description.length} characters, our limit is ${rules.description}.`,
      at: seoText,
      ask: `Shorten the meta description to ${rules.description} characters or fewer.`,
    });
  } else good('description', `Meta description: ${w.description.length} characters`);

  if (rules.on.twins) {
    for (const [field, name, at] of [
      ['title', 'title', seoTitle],
      ['description', 'description', seoText],
    ] as const) {
      const mine = said(w[field]);
      const twin =
        mine && index.pages.find((q) => q.id !== w.id && q.counted && said(q[field]) === mine);
      if (twin) {
        add({
          key: `twin-${field}`,
          level: 'bad',
          text: `The page “${twin.name}” has the same meta ${name}.`,
          at,
          ask: `Write another SEO ${name}: a different page already has this one.`,
        });
      }
    }
  }

  // ----- Keyword -----

  const self: Self = { id: w.id, keyword: w.keyword, above };
  const keywords: Spot = { tab: 'keywords', field: 'focus_keyword' };
  if (!w.keyword) {
    add({
      key: 'keyword',
      level: 'warn',
      text: 'No focus keyword yet: the words people type into Google to find this page.',
      at: keywords,
      ask: 'Suggest one focus keyword in "seo.keyword".',
      keyword: true,
    });
  } else {
    const count = countKeyword(w, rules);
    const there: [name: string, text: string, ask: string, at: Spot][] = [
      [
        'the title (H1)',
        w.h1,
        'the title',
        w.pieces.find((p) => p.place === 'h1')?.at ?? { tab: 'content', field: 'title' },
      ],
      ['the meta title', w.title, 'the SEO title', seoTitle],
      ['the meta description', w.description, 'the meta description', seoText],
      [
        'the first 100 words',
        opening(w),
        'the first 100 words',
        w.pieces.find((p) => !p.short)?.at ?? { tab: 'content' },
      ],
    ];
    const missing = there.filter(([, text]) => !has(text, w.keyword));
    if (missing.length) {
      add({
        key: 'places',
        level: !has(w.h1, w.keyword) && !has(w.title, w.keyword) ? 'bad' : 'warn',
        text: `The keyword is missing in ${missing.map((m) => m[0]).join(', ')}.`,
        at: missing[0][3],
        ask: `Use “${w.keyword}” in a natural way in ${missing.map((m) => m[2]).join(', ')}.`,
        keyword: true,
      });
    } else
      good('places', 'The keyword is in the title, the meta texts and the first 100 words', true);

    if (count.tooMany) {
      add({
        key: 'often',
        level: 'bad',
        text: `Too often: “${count.core}” ${many(count.total, 'time')}, ${count.per100.toFixed(1)} in every 100 words. Our limit is ${rules.per100}.`,
        at: w.pieces.find((p) => !p.short && times(p.text, w.keyword))?.at ?? keywords,
        ask: `“${count.core}” is used ${count.total} times. Use it at most ${count.most} times and put natural words in place of the rest.`,
        keyword: true,
      });
    } else if (count.total) {
      good(
        'often',
        `“${count.core}” ${many(count.total, 'time')} in ${count.words} words: not too often`,
        true,
      );
    } else {
      add({
        key: 'often',
        level: 'warn',
        text: `“${count.core}” stands nowhere on the page in these words.`,
        at: w.pieces.find((p) => !p.short)?.at ?? { tab: 'content' },
        ask: `Write “${count.core}” once or twice in the text.`,
        keyword: true,
      });
    }
    out.push(...wrongPlaces(w, rules, index, self));
    for (const c of clashes(self, index, rules)) {
      if (c.fine) continue;
      add({
        key: `clash-${c.page.id}`,
        level: c.kind === 'same' ? 'bad' : 'warn',
        text:
          c.kind === 'same'
            ? `The page “${c.page.name}” has the same keyword: ${c.page.keyword}`
            : `The page “${c.page.name}” has a similar keyword: ${c.page.keyword}`,
        at: { tab: 'keywords', field: 'same' },
        ask: `Another page (${c.page.path}) is already about “${c.page.keyword}”. Keep this page on a subject of its own and do not repeat that one.`,
      });
    }
  }

  // ----- The rest -----

  if (rules.on.order && w.mine) {
    let last = 1;
    const wrong = (w.levels ?? []).find((h) => {
      const jump = h.level > last + 1;
      last = h.level;
      return jump;
    });
    if (wrong) {
      add({
        key: 'order',
        level: 'warn',
        text: `Headings out of order: “${cut(wrong.text, 40)}” is an H${wrong.level} with no H${wrong.level - 1} above it.`,
        at: wrong.at,
        ask: 'Put the headings in order: an h3 only under an h2, an h4 only under an h3.',
      });
    } else if (w.levels?.length) good('order', 'The headings are in order');
  }
  if (rules.on.alt) {
    const blank = w.pictures.find((p) => !p.alt);
    if (blank) {
      add({
        key: 'alt',
        level: 'warn',
        text: 'A picture has no alt text: a few words on what it shows.',
        at: blank.at,
        ask: 'Write alt text for every picture.',
      });
    } else if (w.pictures.length) good('alt', 'Every picture has alt text');
  }
  for (const p of w.missing) {
    add({
      key: `picture-${p.alt}`,
      level: 'warn',
      text: `A picture is still to be chosen: “${cut(p.alt)}”. Until then the page leaves it out.`,
      at: p.at,
    });
  }

  const half = w.questions.find((q) => !q.question || !q.answer);
  if (half) {
    add({
      key: 'faq-empty',
      level: 'bad',
      text: `A question without ${half.question ? 'an answer' : 'its words'} is not shown on the page${half.question ? `: “${cut(half.question)}”` : ''}.`,
      at: half.at,
      ask: 'Fill in the FAQ that is half empty, or leave it out.',
    });
  }
  if (rules.on.questions) {
    const here = new Set<string>();
    for (const [n, q] of w.questions.entries()) {
      const key = sameText(q.question);
      if (!key) continue;
      const elsewhere = index.pages.find(
        (p) => p.id !== w.id && p.counted && p.questions.includes(key),
      );
      if (here.has(key) || elsewhere) {
        add({
          key: `question-${n}`,
          level: 'warn',
          text: here.has(key)
            ? `The same question twice on this page: “${cut(q.question)}”`
            : `The page “${elsewhere!.name}” asks the same: “${cut(q.question)}”`,
          at: q.at,
          ask: `Put the question “${q.question}” in other words: it is asked elsewhere too.`,
        });
      }
      here.add(key);
    }
  }

  if (rules.on.links) {
    const leaving = linksOut(w).size;
    const few = leaving < rules.links && !w.liveLinks;
    if (few || into === 0) {
      add({
        key: 'links',
        level: 'warn',
        text: [
          ...(few
            ? [
                `${leaving ? `Only ${many(leaving, 'link')}` : 'No link'} from this page to others; have at least ${rules.links}.`,
              ]
            : []),
          ...(into === 0 ? ['Nothing leads to this page: no menu, no footer, no other page.'] : []),
        ].join(' '),
        at: few ? { tab: 'links' } : { tab: 'menu' },
        ask: 'Add links to other pages of the website in "links".',
      });
    } else good('links', `Links to other pages: ${leaving || 'its cards and lists'}`);
  }
  if (w.schemaError) {
    add({
      key: 'schema',
      level: 'bad',
      text: `Your own schema has a mistake, so it is left off the page. ${w.schemaError}`,
      at: { tab: 'seo', field: 'schema_custom' },
    });
  }
  good(
    'length',
    `${w.pieces.reduce((n, p) => n + wordCount(p.text), 0)} words. Length by itself does not rank a page, says Google.`,
  );
  return out;
}

export type Verdict = { bad: number; warn: number; off: boolean };

export function verdict(checks: Check[]): Verdict {
  return {
    bad: checks.filter((c) => c.level === 'bad').length,
    warn: checks.filter((c) => c.level === 'warn').length,
    off: checks.some((c) => c.key === 'noindex' || c.key === 'redirect'),
  };
}

/** The badge beside a page's name. */
export function verdictWords(v: Verdict): { tone: 'bad' | 'warn' | 'ok' | 'off'; text: string } {
  if (v.bad) return { tone: 'bad', text: `SEO: ${v.bad} to fix` };
  if (v.off) return { tone: 'off', text: 'SEO: not in Google' };
  if (v.warn) return { tone: 'warn', text: `SEO: ${v.warn} to improve` };
  return { tone: 'ok', text: 'SEO ready' };
}

/** One line to say after a save. */
export function verdictLine(v: Verdict): string {
  if (v.off && !v.bad) return '';
  if (v.bad) return `SEO: ${many(v.bad, 'mistake')} to fix.`;
  if (v.warn) return `SEO: no mistakes, ${many(v.warn, 'thing')} could be better.`;
  return 'SEO: everything is fine.';
}
