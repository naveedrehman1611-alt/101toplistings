import { safeHref } from '@/components/markdown';

/**
 * The limits every page is checked against, and the list of what Google says
 * now. Kept in settings under "seo_rules" and changed by an admin in Pages → SEO
 * rules. Pure. The limits are the website's own: Google names no number.
 */

export type RuleNote = {
  /** What Google says. */
  says: string;
  /** What it means for this website. */
  means: string;
  source: string;
  url: string;
};

export type SeoRules = {
  /** Most characters of a meta title and a meta description. */
  title: number;
  description: number;
  /** Most times the keyword in 100 words, in one paragraph and in headings. */
  per100: number;
  per_paragraph: number;
  headings: number;
  /** Fewest links from a page to other pages of the website. */
  links: number;
  on: Record<RuleSwitch, boolean>;
  notes: RuleNote[];
};

export const RULE_SWITCHES = [
  ['same', 'The same keyword on two pages'],
  ['near', 'A similar keyword on two pages'],
  ['other', 'Another page’s keyword in this page’s title or text'],
  ['twins', 'The same meta title or description on two pages'],
  ['questions', 'The same question asked twice'],
  ['order', 'The order of the headings'],
  ['alt', 'Pictures without a description (alt text)'],
  ['links', 'Links to and from the page'],
] as const;
export type RuleSwitch = (typeof RULE_SWITCHES)[number][0];

/** Fewer than this many times is never too often, however short the page. */
export const LEAST_TIMES = 6;

export const RULE_LIMITS = [
  ['title', 'Meta title, characters', 30, 120],
  ['description', 'Meta description, characters', 70, 320],
  ['per100', 'Keyword in every 100 words, times', 1, 10],
  ['per_paragraph', 'Keyword in one paragraph, times', 1, 10],
  ['headings', 'Headings with the keyword', 1, 20],
  ['links', 'Links to other pages, at least', 0, 20],
] as const;

const AI_GUIDE = 'https://developers.google.com/search/docs/fundamentals/ai-optimization-guide';

export const DEFAULT_RULES: SeoRules = {
  title: 60,
  description: 160,
  per100: 3,
  per_paragraph: 2,
  headings: 3,
  links: 2,
  on: {
    same: true,
    near: true,
    other: true,
    twins: true,
    questions: true,
    order: true,
    alt: true,
    links: true,
  },
  notes: [
    {
      says: 'Since 7 May 2026 Google search shows no list of FAQs that opens under a result.',
      means:
        'Keep FAQs all the same: visitors get their answer, and the page says it in plain words. FAQ schema does no harm and is not needed.',
      source: 'Google, Search updates',
      url: 'https://developers.google.com/search/updates',
    },
    {
      says: 'AI answers need no special schema and no llms.txt file.',
      means:
        'The page has to be in Google’s index, and the website must not be taken out of generative AI in Search Console.',
      source: 'Google, AI guide',
      url: AI_GUIDE,
    },
    {
      says: 'First-hand writing with something of its own counts most.',
      means:
        'Put your own work, experience or a real example on every page. A program cannot check that, so the SEO tab has a box for you to tick.',
      source: 'Google, AI guide',
      url: AI_GUIDE,
    },
    {
      says: 'Pictures and video next to the text help in AI search.',
      means: 'Give the important pages a picture of your own.',
      source: 'Google, December 2026',
      url: 'https://developers.google.com/search/blog/2026/12/the-ai-search-conversation',
    },
    {
      says: 'Search Console now shows the clicks that come from AI answers.',
      means: 'Look there to see which page works.',
      source: 'Google, December 2026',
      url: 'https://developers.google.com/search/blog/2026/12/search-generative-ai-insights',
    },
  ],
};

export const RULES_KEY = 'seo_rules';

const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** The rules as stored or typed: a missing or impossible value falls back to ours. */
export function parseRules(v: unknown): SeoRules {
  const r = record(v);
  const on = record(r.on);
  const limit = (key: (typeof RULE_LIMITS)[number][0]) => {
    const [, , min, max] = RULE_LIMITS.find((l) => l[0] === key)!;
    const n = Number(r[key]);
    return r[key] !== undefined && Number.isFinite(n)
      ? Math.min(max, Math.max(min, Math.round(n)))
      : DEFAULT_RULES[key];
  };
  return {
    title: limit('title'),
    description: limit('description'),
    per100: limit('per100'),
    per_paragraph: limit('per_paragraph'),
    headings: limit('headings'),
    links: limit('links'),
    on: Object.fromEntries(
      RULE_SWITCHES.map(([key]) => [key, on[key] !== false]),
    ) as SeoRules['on'],
    notes: Array.isArray(r.notes)
      ? r.notes.slice(0, 50).flatMap((raw) => {
          const n = record(raw);
          const says = str(n.says, 600);
          if (!says) return [];
          return [
            {
              says,
              means: str(n.means, 600),
              source: str(n.source, 120),
              url: safeHref(str(n.url, 500)) ?? '',
            },
          ];
        })
      : DEFAULT_RULES.notes,
  };
}
