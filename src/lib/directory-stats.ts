import 'server-only';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { SEARCH_TAG, supabase, tableTag } from './supabase';
import { reportError } from './queries';

/**
 * The one source for every directory-wide figure on the site: the homepage
 * strip and story, the /business-directory header and "at a glance" box, and
 * the About page. Before this, each of those counted on its own (some all
 * taxonomy rows, some only rows with listings) and cached the result at a
 * different time, so the same site printed different numbers.
 *
 * "Live" means a row of the public_listings view, which is listings with
 * status = 'approved' (migration 0007).
 *
 * Each figure is null when its read failed, so pages hide that figure rather
 * than print 0.
 */
export type DirectoryStats = {
  /** Live listings. */
  businessesListed: number | null;
  /** Distinct cities that have at least one live listing. */
  citiesWithListings: number | null;
  /** Distinct countries that have at least one live listing. */
  countriesWithListings: number | null;
  /** Live listings that staff have marked as verified. */
  verifiedListings: number | null;
  /** Live listings published in the last RECENT_DAYS days. */
  recentListings: number | null;
  /** Distinct categories that have at least one live listing (listings.category_id). */
  categoriesWithListings: number | null;
  /** Live listings per country id. */
  listingsByCountry: Record<string, number> | null;
  /** Live listings per city id. */
  listingsByCity: Record<string, number> | null;
  /**
   * Live listings filed directly under each category id, as category or as
   * subcategory. A parent's figure leaves out its children, so use it to rank
   * categories, not as a total to print.
   */
  listingsByCategory: Record<string, number> | null;
  /** Every row of cities, with or without listings. */
  citiesAvailable: number | null;
  /** Every row of categories, subcategories included. */
  categoriesAvailable: number | null;
};

/** About an hour; any admin write to listings or taxonomy expires it sooner (SEARCH_TAG). */
export const DIRECTORY_STATS_REVALIDATE_SECONDS = 3600;

const STATS_TAGS = [
  SEARCH_TAG,
  tableTag('public_listings'),
  tableTag('listings'),
  tableTag('cities'),
  tableTag('categories'),
];

/**
 * The shared anon client keeps reads for 24 hours. These counts are meant to
 * be at most an hour old, so their reads use the same cache with a shorter
 * lifetime and the tags admin writes expire.
 */
const statsFetch: typeof fetch = (input, init) =>
  fetch(input, {
    ...init,
    cache: 'force-cache',
    next: { revalidate: DIRECTORY_STATS_REVALIDATE_SECONDS, tags: STATS_TAGS },
  });

const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  { auth: { persistSession: false }, global: { fetch: statsFetch } },
);

const HEAD_COUNT = { count: 'exact', head: true } as const;

// PostgREST caps a response at 1000 rows on Supabase, so the view is read a
// page at a time. Ten pages bound the work at 10,000 listings; past that the
// distinct counts should move to a SQL aggregate.
const PAGE_SIZE = 1000;
const MAX_PAGES = 10;

async function countRows(table: 'cities' | 'categories'): Promise<number | null> {
  const { count, error } = await db.from(table).select('id', HEAD_COUNT);
  reportError(`${table}.count`, error);
  return error ? null : count;
}

// Not "this month": that figure would fall to zero on the first of every month.
const RECENT_DAYS = 30;

type LiveRow = {
  city_id: string | null;
  category_id: string | null;
  subcategory_id: string | null;
  country_id: string | null;
  verification: string;
  published_at: string | null;
  created_at: string;
};

/** Live listings, plus the distinct cities, countries and categories they sit in. */
async function countLive(): Promise<{
  listings: number;
  cities: number;
  countries: number;
  categories: number;
  verified: number;
  recent: number;
  byCountry: Record<string, number>;
  byCity: Record<string, number>;
  byCategory: Record<string, number>;
} | null> {
  const byCity: Record<string, number> = {};
  const byCountry: Record<string, number> = {};
  const categories = new Set<string>();
  const byCategory: Record<string, number> = {};
  const since = Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000;
  let listings = 0;
  let verified = 0;
  let recent = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE;
    const { data, error } = await db
      .from('public_listings')
      .select(
        'city_id, category_id, subcategory_id, country_id, verification, published_at, created_at',
      )
      .order('id')
      .range(from, from + PAGE_SIZE - 1);
    if (error) {
      reportError('public_listings.stats', error);
      return null;
    }
    const rows = (data ?? []) as LiveRow[];
    for (const row of rows) {
      listings++;
      if (row.city_id) byCity[row.city_id] = (byCity[row.city_id] ?? 0) + 1;
      if (row.country_id) byCountry[row.country_id] = (byCountry[row.country_id] ?? 0) + 1;
      if (row.category_id) categories.add(row.category_id);
      for (const id of new Set([row.category_id, row.subcategory_id])) {
        if (id) byCategory[id] = (byCategory[id] ?? 0) + 1;
      }
      if (row.verification === 'verified') verified++;
      if (Date.parse(row.published_at ?? row.created_at) >= since) recent++;
    }
    if (rows.length < PAGE_SIZE) break;
  }
  return {
    listings,
    cities: Object.keys(byCity).length,
    countries: Object.keys(byCountry).length,
    categories: categories.size,
    verified,
    recent,
    byCountry,
    byCity,
    byCategory,
  };
}

async function loadDirectoryStats(): Promise<DirectoryStats> {
  const [live, citiesAvailable, categoriesAvailable] = await Promise.all([
    countLive(),
    countRows('cities'),
    countRows('categories'),
  ]);
  const stats: DirectoryStats = {
    businessesListed: live?.listings ?? null,
    citiesWithListings: live?.cities ?? null,
    countriesWithListings: live?.countries ?? null,
    verifiedListings: live?.verified ?? null,
    recentListings: live?.recent ?? null,
    categoriesWithListings: live?.categories ?? null,
    listingsByCountry: live?.byCountry ?? null,
    listingsByCity: live?.byCity ?? null,
    listingsByCategory: live?.byCategory ?? null,
    citiesAvailable,
    categoriesAvailable,
  };
  // A failed read is not cached: throwing makes unstable_cache keep nothing,
  // so the next request tries again instead of serving nulls for an hour.
  if (Object.values(stats).some((v) => v === null)) throw new PartialStats(stats);
  return stats;
}

class PartialStats extends Error {
  constructor(readonly stats: DirectoryStats) {
    super('directory stats incomplete');
  }
}

const cachedDirectoryStats = unstable_cache(loadDirectoryStats, ['directory-stats-4'], {
  revalidate: DIRECTORY_STATS_REVALIDATE_SECONDS,
  tags: STATS_TAGS,
});

/** Directory-wide figures, cached for about an hour and shared by every page. */
export const getDirectoryStats = cache(async function getDirectoryStats(): Promise<DirectoryStats> {
  try {
    return await cachedDirectoryStats();
  } catch (e) {
    if (e instanceof PartialStats) return e.stats;
    reportError('directory-stats', { message: e instanceof Error ? e.message : String(e) });
    return {
      businessesListed: null,
      citiesWithListings: null,
      countriesWithListings: null,
      verifiedListings: null,
      recentListings: null,
      categoriesWithListings: null,
      listingsByCountry: null,
      listingsByCity: null,
      listingsByCategory: null,
      citiesAvailable: null,
      categoriesAvailable: null,
    };
  }
});

export type CountryCount = {
  slug: string;
  name: string;
  /** Two-letter ISO code, for the flag; null until an admin fills it in. */
  iso2: string | null;
  listings: number;
};

/**
 * Every country with a live listing, most listings first. The counts are the
 * ones behind getDirectoryStats(), so they always add up to the figures the
 * rest of the site prints. Null when either read failed.
 */
export const getCountryCounts = cache(async function getCountryCounts(): Promise<
  CountryCount[] | null
> {
  const [{ listingsByCountry: counts }, { data, error }] = await Promise.all([
    getDirectoryStats(),
    supabase.from('countries').select('id, slug, name, iso2'),
  ]);
  reportError('countries.counts', error);
  if (error || !counts) return null;
  return data
    .flatMap(({ id, slug, name, iso2 }) => {
      const listings = counts[id as string] ?? 0;
      return listings > 0 ? [{ slug, name, iso2: iso2?.trim() || null, listings }] : [];
    })
    .sort((a, b) => b.listings - a.listings || a.name.localeCompare(b.name));
});
