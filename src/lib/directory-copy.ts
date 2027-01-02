import { firstSentences } from './sentences';

/**
 * Titles and introductions of the category and city pages. Titles say what
 * people type into a search engine; the layout adds "| {brand}" after them.
 */

/** Pages whose best title is not the pattern below. */
const CATEGORY_TITLES: Record<string, string> = {
  plumbers: 'Plumbers in London, Toronto & the US',
  'home-services': 'Home Services Directory – Local Companies',
  'health-medical': 'Health & Medical Directory – Clinics & Care',
  'construction-real-estate': 'Construction & Real Estate Companies',
  'software-houses': 'Software Houses & IT Companies Directory',
  automotive: 'Automotive Business Directory',
  contractors: 'Contractors Directory – Find Local Contractors',
  'law-legal-services': 'Law Firms & Legal Services Directory',
  'seo-agencies': 'SEO Agencies Directory – Compare Companies',
};

export function categoryTitle(slug: string, name: string): string {
  return CATEGORY_TITLES[slug] ?? `${name} Directory – Local Companies`;
}

/**
 * The name to use on a category's own page. Every main category has an "Other"
 * sub-category, which on its own says nothing and would repeat across pages.
 */
export function categoryPageName(
  cat: { name: string; parent_id: string | null },
  all: { id: string; name: string }[],
): string {
  if (cat.name.trim().toLowerCase() !== 'other') return cat.name;
  const parent = all.find((c) => c.id === cat.parent_id);
  return parent ? `${cat.name} ${parent.name}` : cat.name;
}

export function cityTitle(name: string): string {
  return `${name} Business Directory – Local Companies`;
}

/**
 * A category or city introduction in two parts: the first two sentences for
 * the top of the page, and everything after them for below the listings, so a
 * long introduction no longer pushes the businesses down.
 */
export function splitIntro(text: string | null | undefined): { lead: string; rest: string } {
  const all = (text ?? '').replace(/\r\n?/g, '\n').trim();
  const firstBreak = all.search(/\n\s*\n/);
  const firstParagraph = firstBreak < 0 ? all : all.slice(0, firstBreak);
  const lead = firstSentences(firstParagraph, 2);
  return { lead, rest: all.slice(lead.length).trim() };
}

/** True when an introduction already names cities, as links to their pages. */
export function linksToCities(text: string | null | undefined): boolean {
  return /\]\(\s*(?:https?:\/\/[^/)]+)?\/city\//i.test(text ?? '');
}
