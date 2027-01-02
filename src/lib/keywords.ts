import { STOPWORDS, segments } from './keyword-density';

/**
 * Counting a keyword the way a reader would: capital letters, and one or many of
 * a thing, are the same word; and words that every page has, such as "services"
 * or "best", do not make a keyword another one. Pure.
 */

const WEAK = new Set(
  'service best top company agency the for in of and by a to your our on online near me with'.split(
    ' ',
  ),
);

const stem = (w: string) =>
  w.length > 4 && w.endsWith('ies')
    ? `${w.slice(0, -3)}y`
    : w.length > 3 && /[^s]s$/.test(w)
      ? w.slice(0, -1)
      : w;

const seen = new Map<string, string[][]>();

/** The words of a text in runs that no full stop or comma breaks. */
export function runs(text: string): string[][] {
  const known = seen.get(text);
  if (known) return known;
  const made = segments(
    text
      // "Next.js" and "robots.txt" are read as they are said.
      .replace(/(?<=[\p{L}\p{N}])\.(?=[\p{L}\p{N}])/gu, ' ')
      .replace(/['’]s\b/gi, ''),
  ).map((run) => run.map(stem));
  if (seen.size > 5000) seen.clear();
  seen.set(text, made);
  return made;
}
const flat = (text: string) => runs(text).flat();

export const wordCount = (text: string) => flat(text).length;

/** "Local SEO Services" is counted as "Local SEO": weak words at the edges are left off. */
export function core(keyword: string): string {
  const words = keyword.trim().split(/\s+/).filter(Boolean);
  const weak = (w: string) => WEAK.has(flat(w)[0] ?? '');
  let [from, to] = [0, words.length];
  while (to - from > 2 && weak(words[to - 1])) to--;
  while (to - from > 2 && weak(words[from])) from++;
  return words.slice(from, to).join(' ');
}

/** How many times the keyword stands in a text, its words next to each other. */
export function times(text: string, keyword: string): number {
  const needle = flat(core(keyword));
  if (!needle.length) return 0;
  let n = 0;
  for (const run of runs(text)) {
    for (let i = 0; i <= run.length - needle.length; i++) {
      if (!needle.every((w, k) => run[i + k] === w)) continue;
      n++;
      i += needle.length - 1;
    }
  }
  return n;
}

/** The same words as `times` counts, as a pattern for marking them in a text. */
export function pattern(keyword: string): RegExp | null {
  const needle = flat(core(keyword));
  if (!needle.length) return null;
  const word = (w: string) => {
    const safe = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return w.endsWith('y') ? `${safe.slice(0, -1)}(?:y|ies)` : `${safe}s?`;
  };
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${needle.map(word).join("(?:[’']s)?[\\s.-]+")}(?![\\p{L}\\p{N}])`,
    'giu',
  );
}

/** The words that make the keyword what it is, in one order. */
export function meaning(keyword: string): string[] {
  const all = [...new Set(flat(keyword))];
  const own = all.filter((w) => !WEAK.has(w));
  return (own.length ? own : all).sort();
}

/** Every word of the keyword is there, next to each other or not. */
export function has(text: string, keyword: string): boolean {
  const words = new Set(flat(text));
  const wanted = meaning(keyword);
  return wanted.length > 0 && wanted.every((w) => words.has(w));
}

/** Whether two keywords aim at the same search, or nearly so. */
export function compare(a: string, b: string): 'same' | 'near' | null {
  const [x, y] = [meaning(a), meaning(b)].sort((m, n) => m.length - n.length);
  if (!x.length) return null;
  if (x.join(' ') === y.join(' ')) return 'same';
  return x.length > 1 && y.length - x.length === 1 && x.every((w) => y.includes(w)) ? 'near' : null;
}

/** The words a text says most, phrases of up to three words among them. */
export function repeated(texts: string[], most = 14): { words: string; count: number }[] {
  const found = new Map<string, { words: string; count: number; size: number }>();
  for (const text of texts) {
    const plain = segments(text);
    for (const run of plain) {
      const stems = run.map(stem);
      for (let i = 0; i < run.length; i++) {
        for (const size of [1, 2, 3]) {
          if (i + size > run.length) break;
          if (STOPWORDS.has(run[i]) || STOPWORDS.has(run[i + size - 1])) continue;
          if (size === 1 && run[i].length < 3) continue;
          const key = stems.slice(i, i + size).join(' ');
          const e = found.get(key) ?? { words: run.slice(i, i + size).join(' '), count: 0, size };
          e.count++;
          found.set(key, e);
        }
      }
    }
  }
  return [...found.values()]
    .filter((e) => e.count > 2)
    .sort((a, b) => b.count * b.size - a.count * a.size)
    .slice(0, most)
    .map(({ words, count }) => ({ words, count }));
}

/** A question without its capitals and signs, to find the same one again. */
export const sameText = (q: string) =>
  q
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
