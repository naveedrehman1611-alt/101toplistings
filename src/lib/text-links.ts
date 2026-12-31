import type { Field, Fields } from './content/schema';
import { phrase } from './custom-page';

/**
 * Links laid on words in the texts of a page of the website: the same as
 * applyLinks() for an article, for the fields of Admin → Content. Only fields
 * whose page can show a link are touched, and only the first place the words
 * stand in. Pure: the page uses it, and the editor asks it what it found.
 */
export type TextLink = { text: string; href: string };
type Waiting = { link: TextLink; re: RegExp };

/** Spans that must stay as they are: a link, a picture or code. */
const TAKEN = /!?\[[^\]]*\]\([^)]*\)|`[^`]*`/g;

function linkOne(text: string, waiting: Waiting[], found: Set<TextLink>): string {
  for (let i = 0; i < waiting.length; i++) {
    const { link, re } = waiting[i];
    const taken = [...text.matchAll(TAKEN)].map((m) => [m.index, m.index + m[0].length]);
    const all = new RegExp(re.source, 'giu');
    let hit: RegExpExecArray | null;
    while ((hit = all.exec(text))) {
      const [from, to] = [hit.index, hit.index + hit[0].length];
      const line = text.slice(text.lastIndexOf('\n', from) + 1, from);
      // Never in a heading of a longer text.
      if (/^\s*#{1,6}\s/.test(line) || taken.some(([a, b]) => from < b && to > a)) continue;
      text = `${text.slice(0, from)}[${hit[0]}](${link.href})${text.slice(to)}`;
      found.add(link);
      waiting.splice(i--, 1);
      break;
    }
  }
  return text;
}

function visit(field: Field, value: unknown, waiting: Waiting[], found: Set<TextLink>): unknown {
  if (!waiting.length) return value;
  if ((field.kind === 'text' || field.kind === 'textarea') && field.markdown) {
    return typeof value === 'string' ? linkOne(value, waiting, found) : value;
  }
  if (field.kind === 'list' && Array.isArray(value)) {
    return (value as Record<string, unknown>[]).map((item) => {
      const out = { ...item };
      for (const [k, sub] of Object.entries(field.item))
        out[k] = visit(sub, item[k], waiting, found);
      return out;
    });
  }
  return value;
}

/** Texts of a page, in the order a visitor reads them. */
export type ReadText = { id: string; fields: Fields; only?: readonly string[] };

export function linkTexts(
  texts: ReadText[],
  values: Readonly<Record<string, Record<string, unknown>>>,
  links: TextLink[],
): { values: Record<string, Record<string, unknown>>; found: Set<TextLink> } {
  const waiting = links.map((link) => ({ link, re: phrase(link.text) }));
  const found = new Set<TextLink>();
  const out: Record<string, Record<string, unknown>> = {};
  for (const t of texts) {
    if (!waiting.length) break;
    const section = { ...(out[t.id] ?? values[t.id] ?? {}) };
    for (const [k, field] of Object.entries(t.fields)) {
      if (!t.only || t.only.includes(k)) section[k] = visit(field, section[k], waiting, found);
    }
    out[t.id] = section;
  }
  return { values: out, found };
}
