import type { Metadata } from 'next';
import { stripMarkdown } from './markdown-links';
import { sentenceEnds } from './sentences';

/*
 * How titles and descriptions for search results are made from page copy. Pure,
 * so the page editor shows exactly what the live page will say.
 */

/**
 * An editor-written title without a trailing brand ("Local SEO | RankYouSite"),
 * since the root layout's title template adds the brand itself; without this
 * the brand shows twice. The old spellings are matched too.
 */
export function withoutBrandSuffix(title: string, brand: string): string {
  const names = [brand, 'RankYouSite', 'RankYourSite', 'Rank Your Site', 'Rank You Site']
    .filter(Boolean)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`\\s*[|\\-–—·:]\\s*(?:${names.join('|')})\\s*$`, 'i');
  const stripped = title.replace(re, '').trim();
  return stripped || title;
}

/** About what a search result shows of a description before cutting it. */
export const MAX_DESCRIPTION = 160;

/**
 * A meta description from page copy: as many whole sentences as fit in
 * MAX_DESCRIPTION. When even the first is longer, it is cut after a whole word.
 * `fallback` is used as it is when there is no copy.
 */
export function metaDescription(copy: string | null | undefined, fallback: string): string {
  const text = stripMarkdown(copy ?? '');
  if (!text) return fallback;
  if (text.length <= MAX_DESCRIPTION) return text;
  const end = sentenceEnds(text).findLast((e) => e <= MAX_DESCRIPTION);
  if (end) return text.slice(0, end);
  const cut = text.slice(0, MAX_DESCRIPTION - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > 0 ? cut.slice(0, space) : cut).replace(/[\s,;:–—-]+$/, '')}…`;
}

/** The longest title search results show in full, brand included. */
export const MAX_TITLE = 60;

/**
 * A title for the layout's "%s | {brand}" template, or the title alone when
 * the brand would push it past what search results show.
 */
export function titleWithBrand(title: string, brand: string): Metadata['title'] {
  const plain = withoutBrandSuffix(title, brand);
  return `${plain} | ${brand}`.length > MAX_TITLE ? { absolute: plain } : plain;
}

/** What titleWithBrand comes to in the <title> of the page. */
export function wholeTitle(title: string, brand: string): string {
  const made = titleWithBrand(title, brand);
  return typeof made === 'string' ? `${made} | ${brand}` : (made as { absolute: string }).absolute;
}

/** The title and description a page of the website has when nobody wrote any for search engines. */
export type OwnMeta = { title: string | { absolute: string }; description: string };

/** The <title> of a page of the website: the one written for it, or its own. */
export function siteTitle(typed: string, own: OwnMeta['title'], route: string, brand: string) {
  if (!typed) return typeof own === 'string' ? `${own} | ${brand}` : own.absolute;
  if (route === '/') return typed;
  const plain = withoutBrandSuffix(typed, brand);
  return plain.toLowerCase().includes(brand.toLowerCase()) ? plain : `${plain} | ${brand}`;
}
