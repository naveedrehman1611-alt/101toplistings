import { phrase, type PageLink } from './custom-page';
import { compare } from './keywords';
import type { IndexPage, SeoIndex } from './page-seo';
import { linksOut } from './page-seo';
import { PLACES, type PageWords, type Piece } from './page-words';

/**
 * Where a link between two pages of the website would fit: the name or keyword
 * of the one stands in the text of the other, in words that are no link yet.
 * Pure; it only points out places, and changes no text.
 */

export type LinkPlace = {
  /** The words as they stand in the text. */
  words: string;
  before: string;
  after: string;
  /** "Text", "FAQs" and so on. */
  place: string;
};

const GAP = '\u0001';
const AROUND = 42;

const placeName = new Map<string, string>(PLACES);

function around(piece: Piece, at: number, length: number): LinkPlace {
  const text = piece.free!;
  const tidy = (t: string) => t.replaceAll(GAP, '').replace(/\s+/g, ' ');
  const start = Math.max(0, at - AROUND);
  const end = Math.min(text.length, at + length + AROUND);
  return {
    words: text.slice(at, at + length),
    before: `${start ? '…' : ''}${tidy(text.slice(start, at))}`,
    after: `${tidy(text.slice(at + length, end))}${end < text.length ? '…' : ''}`,
    place: placeName.get(piece.place) ?? '',
  };
}

/** One word alone, such as "blog" or "pricing", is too little to go by. */
const enough = (words: string) => /\S\s+\S/.test(words.trim());

/** The first place one of these phrases stands in, the longest phrase first. */
function firstPlace(
  pieces: Piece[],
  phrases: string[],
): { piece: Piece; at: number; length: number } | null {
  for (const words of phrases.filter(enough).sort((a, b) => b.length - a.length)) {
    const re = phrase(words);
    for (const piece of pieces) {
      const hit = piece.free ? re.exec(piece.free) : null;
      if (hit) return { piece, at: hit.index, length: hit[0].length };
    }
  }
  return null;
}

export type Suggestion = LinkPlace & { to: IndexPage };

/** Words in this page's text that could lead to another page. */
export function suggestLinks(
  w: PageWords,
  links: PageLink[],
  index: SeoIndex,
  above: string[],
): Suggestion[] {
  const there = linksOut(w);
  const waiting = index.pages.filter(
    (p) =>
      p.id !== w.id &&
      p.counted &&
      !above.includes(p.id) &&
      !there.has(p.path) &&
      !links.some((l) => l.page_id === p.id || l.href === p.path),
  );
  // Words given to one page are taken for the next.
  const pieces = w.pieces.filter((p) => p.free).map((p) => ({ ...p }));
  for (const l of links) {
    const hit = l.text ? firstPlaceOf(pieces, l.text) : null;
    if (hit) blank(hit);
  }
  return waiting
    .map((to) => ({ to, longest: Math.max(0, ...to.words_for_links.map((t) => t.length)) }))
    .sort((a, b) => b.longest - a.longest)
    .flatMap(({ to }) => {
      // The page's own keyword is not for another page.
      const phrases = to.words_for_links.filter((t) => compare(t, w.keyword) !== 'same');
      const hit = firstPlace(pieces, phrases);
      if (!hit) return [];
      const found = { to, ...around(hit.piece, hit.at, hit.length) };
      blank(hit);
      return [found];
    });
}

const firstPlaceOf = (pieces: Piece[], words: string) => {
  const re = phrase(words);
  for (const piece of pieces) {
    const hit = piece.free ? re.exec(piece.free) : null;
    if (hit) return { piece, at: hit.index, length: hit[0].length };
  }
  return null;
};
function blank({ piece, at, length }: { piece: Piece; at: number; length: number }) {
  const text = piece.free!;
  piece.free = text.slice(0, at) + GAP.repeat(length) + text.slice(at + length);
}

export type Mention = LinkPlace & { page: string; path: string; edit: string };

/** Places in the texts of the other pages that could lead to this one. */
export function findMentions(
  self: { id: string; path: string },
  phrases: string[],
  pages: { page: IndexPage; words: PageWords }[],
): Mention[] {
  return pages.flatMap(({ page, words }) => {
    if (page.id === self.id || linksOut(words).has(self.path)) return [];
    const hit = firstPlace(
      words.pieces,
      // Words that page wants to be found with itself stay its own.
      phrases.filter((t) => compare(t, words.keyword) !== 'same'),
    );
    return hit
      ? [
          {
            page: page.name,
            path: page.path,
            edit: page.edit,
            ...around(hit.piece, hit.at, hit.length),
          },
        ]
      : [];
  });
}
