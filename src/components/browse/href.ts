import type { BrowseSort } from '@/lib/browse';

export type ListingsParams = {
  q?: string;
  category?: string;
  country?: string;
  city?: string;
  /** Lowest average rating. */
  rating?: 3 | 4;
  verified?: boolean;
  sort?: BrowseSort;
  /** Left out for the default grid. */
  view?: 'list';
  page?: number;
};

// Spelled out rather than read from BROWSE_SORTS so this module stays
// type-only against the data layer and is safe to import anywhere.
const DEFAULT_SORT: BrowseSort = 'featured';

/**
 * Every /business-directory link is built here. Keys always come out in the same order
 * and defaults are left out, so each view has exactly one URL.
 */
export function listingsHref(p: ListingsParams): string {
  const qs = new URLSearchParams();
  if (p.q) qs.set('q', p.q);
  if (p.category) qs.set('category', p.category);
  if (p.country) qs.set('country', p.country);
  if (p.city) qs.set('city', p.city);
  if (p.rating) qs.set('rating', String(p.rating));
  if (p.verified) qs.set('verified', '1');
  if (p.sort && p.sort !== DEFAULT_SORT) qs.set('sort', p.sort);
  if (p.view) qs.set('view', p.view);
  if (p.page && p.page > 1) qs.set('page', String(p.page));
  const s = qs.toString();
  return s ? `/business-directory?${s}` : '/business-directory';
}
