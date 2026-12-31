import { canonicalHref } from './legacy-redirects';

/*
 * One page, one place in the footer. The save actions and the footer form both
 * use this, so the form warns about exactly what the server would refuse.
 */

export type FooterColumn = {
  id: string;
  heading: string;
  /** A hidden column takes no place in the footer. */
  visible: boolean;
  links: { label: string; href: string }[];
};

/** Old address → new address, from Admin → Redirects. */
export type RedirectMap = Record<string, string>;

const SITE_HOST = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL ?? '').host.replace(/^www\./, '');
  } catch {
    return '';
  }
})();

/**
 * The page a link ends on, whatever way it is written: our own domain, a last
 * "/", a "?…" or "#…", an old address and an admin redirect make no difference.
 */
export function pageAddress(href: string, redirects: RedirectMap = {}): string {
  let to = href.trim();
  if (/^(mailto|tel):/i.test(to) || to.startsWith('#')) return to.toLowerCase();
  for (let hop = 0; hop < 5; hop++) {
    if (/^https?:\/\//i.test(to)) {
      if (!URL.canParse(to)) return to;
      const url = new URL(to);
      const host = url.host.replace(/^www\./, '');
      if (host !== SITE_HOST) return `${host}${url.pathname.replace(/\/+$/, '')}`;
      to = url.pathname;
    }
    to = to.replace(/[?#].*$/, '').replace(/(.)\/+$/, '$1') || '/';
    to = canonicalHref(to);
    const next = Object.hasOwn(redirects, to) ? redirects[to]! : '';
    if (!next || next === to) return to;
    to = next;
  }
  return to;
}

/** Every page the footer links to, with the columns and positions that link to it. */
export function footerPlaces(columns: FooterColumn[], redirects: RedirectMap = {}) {
  const places = new Map<string, { column: FooterColumn; index: number; label: string }[]>();
  for (const column of columns) {
    if (!column.visible) continue;
    column.links.forEach((link, index) => {
      if (!link.label.trim() || !link.href.trim()) return;
      const page = pageAddress(link.href, redirects);
      places.set(page, [...(places.get(page) ?? []), { column, index, label: link.label.trim() }]);
    });
  }
  return places;
}

const nameOf = (c: FooterColumn) => c.heading.trim() || 'another column';

/**
 * The first page that `after` links to more often than `before` did, in words
 * for the person saving. A double that was already there does not stop them
 * from saving something else; the footer shows it once.
 */
export function footerClash(
  before: FooterColumn[],
  after: FooterColumn[],
  redirects: RedirectMap = {},
): string | null {
  const old = footerPlaces(before, redirects);
  for (const [page, places] of footerPlaces(after, redirects)) {
    const had = old.get(page) ?? [];
    if (places.length < 2 || places.length <= had.length) continue;
    // Where it was before stays; the other one is what was just added.
    const kept = places.find((p) => had.some((h) => h.column.id === p.column.id)) ?? places[0]!;
    const added = places.find((p) => p !== kept)!;
    return added.column.id === kept.column.id
      ? `${added.label} is in ${nameOf(kept.column)} twice.`
      : `${added.label} is already in ${nameOf(kept.column)}.`;
  }
  return null;
}
