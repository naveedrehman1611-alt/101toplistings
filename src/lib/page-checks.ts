import { has, sameText, wordCount } from './keywords';
import { linksOut, opening, type SeoIndex } from './page-seo';
import type { PageWords, Spot } from './page-words';
import type { SeoRules } from './seo-rules';

/**
 * Ten things that make a page easy to quote for AI assistants, and easy to read
 * for everybody else. Pure; it only tells, and stops no save.
 */

export type AiCheck = {
  ok: boolean;
  text: string;
  at: Spot;
  /** The same in words for Claude or ChatGPT. */
  ask?: string;
};

/** Words in the short answer, in an FAQ answer and in a paragraph. */
const ANSWER = [15, 60] as const;
const MAX_FAQ = 80;
const MAX_PARAGRAPH = 90;
const LEAST_FAQS = 4;

const words = (t: string) => t.split(/\s+/).filter(Boolean).length;

export function aiChecks(
  w: PageWords,
  rules: SeoRules,
  index: SeoIndex,
  into: number | null,
): AiCheck[] {
  const faqs: Spot = { tab: 'faqs' };
  const question: Spot = { tab: 'faqs', field: 'question' };
  const text = w.pieces.filter((p) => p.place === 'answer' && !p.short).map((p) => p.text);
  const answer = words(text.join(' '));
  const asked = w.pieces.some((p) => p.place === 'answer' && p.short);
  // The main question has an answer of its own rule above.
  const questions = w.questions.filter((q) => q.at.field !== 'question');
  const long = questions.find((q) => !q.answer || words(q.answer) > MAX_FAQ);

  const here = new Set<string>();
  const twice = w.questions.find((q) => {
    const key = sameText(q.question);
    if (!key) return false;
    const again =
      here.has(key) ||
      index.pages.some((p) => p.id !== w.id && p.counted && p.questions.includes(key));
    here.add(key);
    return again;
  });
  const missing = [w.h1, w.title, w.description, opening(w)].some((t) => !has(t, w.keyword));
  const heavy = w.pieces.find(
    (p) => !p.short && p.place === 'text' && words(p.text) > MAX_PARAGRAPH,
  );
  const leaving = linksOut(w).size;

  return [
    {
      ok: asked && answer >= ANSWER[0] && answer <= ANSWER[1],
      text: `A direct answer at the start of the page (${ANSWER[0]} to ${ANSWER[1]} words)${answer ? `: ${answer} words now` : ''}`,
      at: question,
      ask: 'Write "shortAnswer": the main question people ask, and a direct answer of two or three sentences.',
    },
    {
      ok: questions.length >= LEAST_FAQS,
      text: `FAQs: ${questions.length}. At least ${LEAST_FAQS} are good, and there is no limit`,
      at: questions[0]?.at ?? faqs,
      ask: 'Add FAQs with real questions people ask, in "addFaqs". Do not repeat a question.',
    },
    {
      ok: questions.length > 0 && !long,
      text: long?.question
        ? `Every answer short and direct. Too long or empty: “${long.question.slice(0, 60)}”`
        : 'Every answer short and direct',
      at: long?.at ?? faqs,
      ask: `Write long FAQ answers again: the first sentence answers directly, ${MAX_FAQ} words at most.`,
    },
    {
      ok: !twice,
      text: twice
        ? `No question twice, on this page or another. Asked again: “${twice.question.slice(0, 60)}”`
        : 'No question twice, on this page or another',
      at: twice?.at ?? faqs,
      ask: `Put the question “${twice?.question ?? ''}” in other words: it is asked elsewhere too.`,
    },
    {
      ok: Boolean(w.keyword) && !missing,
      text: 'The focus keyword in the title, the meta texts and the first 100 words',
      at: { tab: 'keywords', field: 'focus_keyword' },
      ask: w.keyword
        ? `Use “${w.keyword}” in a natural way in the title, the SEO title, the description and the first 100 words.`
        : 'Suggest one focus keyword in "seo.keyword".',
    },
    {
      ok: !heavy,
      text: heavy
        ? `Short paragraphs. This one has ${wordCount(heavy.text)} words: “${heavy.text.slice(0, 50).trimEnd()}…”`
        : 'Short paragraphs, easy to read',
      at: heavy?.at ?? { tab: 'content' },
      ask: `Split long paragraphs: ${MAX_PARAGRAPH} words at most, one idea in each.`,
    },
    {
      ok: w.listed || w.liveLinks,
      text: 'A list, cards or a table on the page',
      at: { tab: 'content' },
      ask: 'Add a list, a table or cards where they make the page easier to read.',
    },
    {
      ok: (leaving >= rules.links || w.liveLinks) && into !== 0,
      text: `Interlinks: ${rules.links} or more to other pages, and one that leads here`,
      at: { tab: 'links' },
      ask: 'Add 2 to 5 links with "links". Use words that already stand in the text, and only the allowed addresses.',
    },
    // The website's own pages have no writer's name to show.
    ...(w.mine
      ? [
          {
            ok: w.byline,
            text: 'The writer’s name and the date of the last change are shown',
            at: { tab: 'ai', field: 'byline' } as const,
            ask: 'Set "design.showWriter" to true.',
          },
        ]
      : []),
    {
      ok: w.indexed && !w.redirected,
      text: 'Google and AI tools may read the page',
      at: w.mine && w.redirected ? { tab: 'menu' } : { tab: 'seo' },
    },
  ];
}
