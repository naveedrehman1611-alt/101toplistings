import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { READ_REVALIDATE_SECONDS, SEARCH_TAG, supabase } from './supabase';
import { mediaUrl, type MediaItem } from './media';
import { isMissingColumnError } from './review-criteria';
import { maskPhone, maskPhonesInText } from './phone';
import { canonicalHref } from './legacy-redirects';
import { toExcerpt } from './excerpt';

/**
 * Every read below used to end in `data ?? []`, which makes a failed request
 * indistinguishable from an empty table: if the project is restricted, the key
 * is rotated or RLS changes, the site renders its empty states and reports
 * nothing. Routing every read through here keeps the graceful fallback but
 * makes the failure visible in the server logs.
 */
export function reportError(what: string, error: { message: string; code?: string } | null): void {
  if (!error) return;
  console.error(
    `[supabase] ${what} failed: ${error.message}${error.code ? ` (${error.code})` : ''}`,
  );
}

/** Card text is clamped to two lines, so the rest of a long description never ships. */
const CARD_TEXT = 240;

type Result<T> = { data: T | null; error: { message: string; code?: string } | null };

async function read<T>(what: string, q: PromiseLike<Result<T>>): Promise<T | null> {
  const { data, error } = await q;
  reportError(what, error);
  return data;
}

async function readList<T>(what: string, q: PromiseLike<Result<T[]>>): Promise<T[]> {
  return (await read(what, q)) ?? [];
}

export type Setting = Record<string, unknown>;

export type ListingCard = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  category_id: string | null;
  city_id: string | null;
  latitude: number | null;
  longitude: number | null;
  rating_average: number | null;
  review_count: number;
  is_featured: boolean;
  published_at: string | null;
  distance_km: number | null;
  total_count: number;
  /** Added by attachCovers, not by search_listings. */
  cover_url?: string | null;
};

export type Category = {
  id: string;
  parent_id: string | null;
  slug: string;
  name: string;
  description: string | null;
  icon: string | null;
  is_featured: boolean;
};

export type City = {
  id: string;
  slug: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  intro_copy: string | null;
  is_featured: boolean;
};

export type PageSection = {
  section_key: string;
  section_type: string;
  sort_order: number;
  heading: string | null;
  subheading: string | null;
  body: string | null;
  cta_label: string | null;
  cta_url: string | null;
  item_limit: number | null;
};

export type MenuItem = { label: string; url: string; sort_order: number };

/** Every user-visible string comes from the database (§9.5.1). */
export const getSettings = cache(async function getSettings(): Promise<Record<string, unknown>> {
  const data = await readList('settings.select', supabase.from('settings').select('key, value'));
  const out: Record<string, unknown> = {};
  for (const row of data) out[row.key as string] = row.value;
  return out;
});

export function settingText(settings: Record<string, unknown>, key: string, fallback = ''): string {
  const v = settings[key];
  return typeof v === 'string' ? v : fallback;
}

/**
 * One round trip, not two: the menu row is matched through an inner join rather
 * than fetched first and joined in JS. The root layout renders four menus on
 * every route, so the saving is four requests per render.
 */
export const getMenu = cache(async function getMenu(
  location: string,
  name?: string,
): Promise<MenuItem[]> {
  let q = supabase
    .from('menu_items')
    .select('label, url, sort_order, menus!inner(location, name)')
    .eq('menus.location', location)
    .eq('is_visible', true)
    .order('sort_order');
  if (name) q = q.eq('menus.name', name);
  const rows = await readList('menu_items.select', q);
  // Stored links can predate a route change; render the final URL, not a redirect.
  return rows.map(({ label, url, sort_order }) => ({
    label,
    url: canonicalHref(url as string),
    sort_order,
  })) as MenuItem[];
});

export const getPageSections = cache(async function getPageSections(
  slug: string,
): Promise<PageSection[]> {
  const rows = await readList(
    'page_sections.select',
    supabase
      .from('page_sections')
      .select(
        'section_key, section_type, sort_order, heading, subheading, body, cta_label, cta_url, item_limit, pages!inner(slug)',
      )
      .eq('pages.slug', slug)
      .eq('is_enabled', true)
      .order('sort_order'),
  );
  // The joined `pages` row is a filter, not payload — drop it before it reaches
  // the components.
  return rows.map((row) => {
    const { pages, ...section } = row as PageSection & { pages: unknown };
    void pages;
    return { ...section, cta_url: section.cta_url && canonicalHref(section.cta_url) };
  }) as PageSection[];
});

export function findSection(sections: PageSection[], key: string): PageSection | undefined {
  return sections.find((s) => s.section_key === key);
}

export type SearchArgs = {
  query?: string;
  categoryId?: string;
  cityId?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  sort?: 'nearest' | 'newest' | 'oldest' | 'rating' | 'alphabetical';
  limit?: number;
  offset?: number;
};

/**
 * Single entry point for listing search (§7.5.6). Keyword, category, location,
 * radius, rating, sort and paging all resolve server-side in one Postgres call —
 * no distance is ever computed in the browser (§7.5.4).
 */
export async function searchListings(args: SearchArgs): Promise<ListingCard[]> {
  return (await searchListingsResult(args)).listings;
}

type SearchRow = Omit<ListingCard, 'cover_url'>;

/** One search_listings call, retried once on a network failure. Throws on error. */
async function rpcSearch(args: SearchArgs): Promise<SearchRow[]> {
  const call = () =>
    supabase.rpc('search_listings', {
      p_query: args.query ?? null,
      p_category_id: args.categoryId ?? null,
      p_city_id: args.cityId ?? null,
      p_lat: args.lat ?? null,
      p_lng: args.lng ?? null,
      p_radius_km: args.radiusKm ?? null,
      p_sort: args.sort ?? 'newest',
      p_limit: args.limit ?? 12,
      p_offset: args.offset ?? 0,
    });
  let { data, error } = await call();
  // "fetch failed" is a network-level failure (DNS, TLS, cold connection), not
  // a query error, and is often transient on serverless. One retry is cheap.
  if (error && /fetch failed/i.test(error.message)) ({ data, error } = await call());
  if (error) throw error;
  return (data ?? []) as SearchRow[];
}

/**
 * Browse views — a category, a city, a sort order and a page, with no keyword
 * and no location — are a small, finite set that every visitor, link prefetch
 * and crawler repeats. PostgREST RPC is a POST, which the fetch-level Data
 * Cache never stores, so without this every render of a category, city or
 * listings page, and the homepage carousel, was a database call. Results are
 * kept for READ_REVALIDATE_SECONDS under SEARCH_TAG, which writes expire.
 * rpcSearch throws on failure, so an outage is never cached.
 */
const cachedRpcSearch = unstable_cache(rpcSearch, ['search_listings'], {
  revalidate: READ_REVALIDATE_SECONDS,
  tags: [SEARCH_TAG],
});

/**
 * searchListings, but also saying whether the read failed, for callers that
 * render a distinct error state (the homepage carousel) instead of "no results".
 */
export async function searchListingsResult(
  args: SearchArgs,
): Promise<{ listings: ListingCard[]; failed: boolean }> {
  const browse = !args.query && args.lat === undefined && args.lng === undefined;
  // Only the views people and crawlers actually repeat are stored: default
  // sort, first three pages. Every other sort/page combination was written to
  // the cache once and almost never read again, which is what used up the
  // Vercel Hobby "ISR Writes" quota (225K writes vs 112K reads, Oct 2026).
  const cacheable =
    browse && (args.sort ?? 'newest') === 'newest' && (args.offset ?? 0) < (args.limit ?? 12) * 3;
  try {
    const rows = cacheable
      ? // Normalised so equivalent calls share one cache entry.
        await cachedRpcSearch({
          categoryId: args.categoryId,
          cityId: args.cityId,
          sort: args.sort ?? 'newest',
          limit: args.limit ?? 12,
          offset: args.offset ?? 0,
        })
      : await rpcSearch(args);
    return { listings: await attachCovers(rows), failed: false };
  } catch (e) {
    // Logs and degrades instead of throwing. Throwing took down every page that
    // lists businesses (home, listings, search, category, city and even listing
    // detail via "related") with Next's bare "This page couldn't load" whenever
    // Supabase was unreachable, and most of those routes render per request, so
    // there was no cached page to fall back to. The failure stays visible in the
    // runtime logs via reportError.
    reportError('search_listings', e as { message: string; code?: string });
    return { listings: [], failed: true };
  }
}

/**
 * Adds each card's cover image URL with one extra query for the whole page of
 * results, which keeps search_listings itself untouched. A failure here only
 * costs the covers, never the search, so cards fall back to the gradient.
 */
async function attachCovers<T extends { id: string }>(
  cards: T[],
): Promise<(T & { cover_url?: string | null })[]> {
  if (cards.length === 0) return cards;
  const covers = await coverUrls(cards.map((c) => c.id));
  return cards.map((c) => ({ ...c, cover_url: covers.get(c.id) ?? null }));
}

/**
 * Cover image URL by listing id, in one query for a whole page of results.
 * Empty on any failure: a listing without a cover falls back to the gradient,
 * so losing the covers must never cost the results they decorate.
 */
export async function coverUrls(listingIds: string[]): Promise<Map<string, string>> {
  if (listingIds.length === 0) return new Map();
  const { data, error } = await supabase
    .from('listing_images')
    .select('listing_id, media(path)')
    .eq('kind', 'cover')
    .in('listing_id', listingIds);
  if (error || !data) return new Map();
  const rows = data as unknown as { listing_id: string; media: { path: string } | null }[];
  return new Map(
    rows.flatMap((r) => (r.media ? [[r.listing_id, mediaUrl(r.media.path)] as const] : [])),
  );
}

export type ListingImage = MediaItem & { url: string };

export type ListingImages = {
  cover: ListingImage | null;
  logo: ListingImage | null;
  gallery: ListingImage[];
};

/** Cover, logo and gallery for a public listing page. RLS returns rows only for approved listings. */
export async function getListingImages(listingId: string): Promise<ListingImages> {
  const { data } = await supabase
    .from('listing_images')
    .select('kind, sort_order, media(id, path, alt, width, height)')
    .eq('listing_id', listingId)
    .order('sort_order');
  const rows = (data ?? []) as unknown as { kind: string; media: MediaItem | null }[];
  const withUrl = (m: MediaItem): ListingImage => ({ ...m, url: mediaUrl(m.path) });
  const pick = (kind: string) => {
    const m = rows.find((r) => r.kind === kind)?.media;
    return m ? withUrl(m) : null;
  };
  return {
    cover: pick('cover'),
    logo: pick('logo'),
    gallery: rows.flatMap((r) => (r.kind === 'gallery' && r.media ? [withUrl(r.media)] : [])),
  };
}

export const getCategories = cache(async function getCategories(
  featuredOnly = false,
): Promise<Category[]> {
  let q = supabase
    .from('categories')
    .select('id, parent_id, slug, name, description, icon, is_featured')
    .order('sort_order')
    .order('name');
  if (featuredOnly) q = q.eq('is_featured', true);
  return treeOrder((await readList('categories.select', q)) as Category[]);
});

/**
 * Parents in their sort order, each followed by its own children, so every
 * dropdown and index reads as a tree. Children whose parent is missing from
 * the list are kept, after the tree.
 */
function treeOrder(rows: Category[]): Category[] {
  const ids = new Set(rows.map((c) => c.id));
  const kids = new Map<string, Category[]>();
  for (const c of rows) {
    if (c.parent_id && ids.has(c.parent_id))
      kids.set(c.parent_id, [...(kids.get(c.parent_id) ?? []), c]);
  }
  const out: Category[] = [];
  for (const c of rows) {
    if (c.parent_id && ids.has(c.parent_id)) continue;
    out.push(c, ...(kids.get(c.id) ?? []));
  }
  return out;
}

export const getCategoryBySlug = cache(async function getCategoryBySlug(
  slug: string,
): Promise<Category | null> {
  const data = await read(
    'categories.bySlug',
    supabase
      .from('categories')
      .select('id, parent_id, slug, name, description, icon, is_featured')
      .eq('slug', slug)
      .maybeSingle(),
  );
  return (data as Category | null) ?? null;
});

export const getCities = cache(async function getCities(featuredOnly = false): Promise<City[]> {
  let q = supabase
    .from('cities')
    .select('id, slug, name, latitude, longitude, intro_copy, is_featured')
    .order('name');
  if (featuredOnly) q = q.eq('is_featured', true);
  return (await readList('cities.select', q)) as City[];
});

export const getCityBySlug = cache(async function getCityBySlug(
  slug: string,
): Promise<City | null> {
  const data = await read(
    'cities.bySlug',
    supabase
      .from('cities')
      .select('id, slug, name, latitude, longitude, intro_copy, is_featured')
      .eq('slug', slug)
      .maybeSingle(),
  );
  return (data as City | null) ?? null;
});

export type ListingDetail = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  category_id: string | null;
  subcategory_id: string | null;
  city_id: string | null;
  phone_primary: string | null;
  phone_secondary: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  postal_code: string | null;
  latitude: number | null;
  longitude: number | null;
  social_links: { label: string; url: string }[];
  rating_average: number | null;
  review_count: number;
  is_featured: boolean;
  verification: string;
  published_at: string | null;
  seo_title: string | null;
  seo_description: string | null;
  // Migration 0030; empty until it is applied.
  services: string[];
  google_maps_url: string | null;
  /** The number itself never leaves the database view. */
  whatsapp_masked: string | null;
};

const LISTING_COLUMNS =
  'id, slug, name, tagline, description, category_id, subcategory_id, city_id, phone_primary, phone_secondary, email, website, address, postal_code, latitude, longitude, social_links, rating_average, review_count, is_featured, verification, published_at, seo_title, seo_description';
const LISTING_COLUMNS_0030 = 'services, google_maps_url, whatsapp_masked';

export type OpeningHour = {
  day_of_week: number;
  opens_at: string | null;
  closes_at: string | null;
  is_closed: boolean;
  is_24h: boolean;
};

/** Reads the public projection, which omits every ownership/audit column (criterion 50). */
export const getListing = cache(async function getListing(
  slug: string,
): Promise<ListingDetail | null> {
  const run = (columns: string) =>
    supabase.from('public_listings').select(columns).eq('slug', slug).maybeSingle();
  let { data, error } = await run(`${LISTING_COLUMNS}, ${LISTING_COLUMNS_0030}`);
  if (isMissingColumnError(error)) ({ data, error } = await run(LISTING_COLUMNS));
  reportError('public_listings.bySlug', error);
  const listing = (data as unknown as ListingDetail | null) ?? null;
  return listing
    ? {
        ...listing,
        services: (listing.services ?? []).flatMap((s) => maskPhonesInText(s) || []),
        google_maps_url: listing.google_maps_url ?? null,
        whatsapp_masked: maskPhone(listing.whatsapp_masked ?? null),
        phone_primary: maskPhone(listing.phone_primary),
        phone_secondary: maskPhone(listing.phone_secondary),
        // Numbers typed into the text are masked too: the page, its meta
        // description and its structured data are all built from these.
        tagline: maskPhonesInText(listing.tagline),
        description: maskPhonesInText(listing.description),
        seo_title: maskPhonesInText(listing.seo_title),
        seo_description: maskPhonesInText(listing.seo_description),
      }
    : null;
});

export async function getOpeningHours(listingId: string): Promise<OpeningHour[]> {
  return (await readList(
    'opening_hours.select',
    supabase
      .from('opening_hours')
      .select('day_of_week, opens_at, closes_at, is_closed, is_24h')
      .eq('listing_id', listingId)
      .order('day_of_week'),
  )) as OpeningHour[];
}

/**
 * Slugs only, and always bounded. An unbounded select over the largest table on
 * the site is how a sitemap or a build quietly turns into the biggest egress
 * item there is; callers that prerender pass a small limit and let ISR cover
 * the rest.
 */
export async function getAllListingSlugs(limit = 5000): Promise<string[]> {
  const rows = await readList(
    'public_listings.slugs',
    supabase
      .from('public_listings')
      .select('slug')
      .order('published_at', { ascending: false })
      .limit(limit),
  );
  return rows.map((r) => (r as { slug: string }).slug);
}

/**
 * The sitemap's listing entries: the slug plus updated_at for <lastmod>. The
 * touch trigger (0007) keeps updated_at current, so the date moves only when
 * the listing itself changes. Bounded for the same reason as above.
 */
export async function getSitemapListings(
  limit = 5000,
): Promise<{ slug: string; updated_at: string | null }[]> {
  return (await readList(
    'public_listings.sitemap',
    supabase
      .from('public_listings')
      .select('slug, updated_at')
      .order('published_at', { ascending: false })
      .limit(limit),
  )) as { slug: string; updated_at: string | null }[];
}

export type BlogPost = {
  id: string;
  slug: string;
  title: string;
  standfirst: string | null;
  body: string | null;
  read_minutes: number | null;
  is_featured: boolean;
  published_at: string | null;
  category_id: string | null;
};

/** Everything about a post except the article body. */
export type BlogPostSummary = Omit<BlogPost, 'body'>;

const POST_SUMMARY_COLUMNS =
  'id, slug, title, standfirst, read_minutes, is_featured, published_at, category_id';

/**
 * The index, the related-articles rail and the sitemap all need titles and
 * slugs, never the article text. Selecting `body` there shipped every post in
 * full on pages that render none of it — the single largest over-fetch in the
 * read path.
 */
export const getBlogPosts = cache(async function getBlogPosts(
  limit = 50,
): Promise<BlogPostSummary[]> {
  return (await readList(
    'blog_posts.select',
    supabase
      .from('blog_posts')
      .select(POST_SUMMARY_COLUMNS)
      .eq('is_published', true)
      .order('published_at', { ascending: false })
      .limit(limit),
  )) as BlogPostSummary[];
});

/**
 * Every published post for the sitemap, with the dates <lastmod> needs.
 * getBlogPosts() stops at 50 for the index pages, which silently dropped
 * older posts from the sitemap; this selects two short columns, so a much
 * higher bound stays cheap.
 */
export async function getSitemapPosts(
  limit = 5000,
): Promise<{ slug: string; updated_at: string | null; published_at: string | null }[]> {
  return (await readList(
    'blog_posts.sitemap',
    supabase
      .from('blog_posts')
      .select('slug, updated_at, published_at')
      .eq('is_published', true)
      .order('published_at', { ascending: false })
      .limit(limit),
  )) as { slug: string; updated_at: string | null; published_at: string | null }[];
}

export type BlogAuthorRow = {
  name: string;
  role: string | null;
  bio: string | null;
  profile_url: string | null;
  photo: MediaRow | null;
};
export type BlogPostDetail = BlogPost & {
  updated_at: string | null;
  seo_title: string | null;
  seo_description: string | null;
  canonical_url: string | null;
  category: { name: string; slug: string } | null;
  cover: MediaRow | null;
  /** The blog editor's article (0033); an older post has only `body`. */
  content?: unknown;
  og_image?: MediaRow | null;
  author?: BlogAuthorRow | null;
};

const POST_COLUMNS =
  `${POST_SUMMARY_COLUMNS}, body, updated_at, seo_title, seo_description, canonical_url, ` +
  'category:blog_categories!blog_posts_category_id_fkey(name, slug), ' +
  'cover:media!blog_posts_cover_fk(path, alt, width, height)';
const POST_COLUMNS_0033 =
  `${POST_COLUMNS}, content, ` +
  'og_image:media!blog_posts_og_image_id_fkey(path, alt, width, height), ' +
  'author:blog_authors!blog_posts_byline_author_id_fkey(name, role, bio, profile_url, ' +
  'photo:media!blog_authors_photo_id_fkey(path, alt, width, height))';

export const getBlogPost = cache(async function getBlogPost(
  slug: string,
): Promise<BlogPostDetail | null> {
  const run = (columns: string) =>
    supabase
      .from('blog_posts')
      .select(columns)
      .eq('slug', slug)
      // RLS already hides drafts from this anon client; the filter states the
      // intent so a draft stays unreachable without relying on the policy alone.
      .eq('is_published', true)
      .maybeSingle();
  let { data, error } = await run(POST_COLUMNS_0033);
  // Until 0033 has run its columns and tables are missing; the post still shows.
  if (error && (isMissingColumnError(error) || error.code === 'PGRST200')) {
    ({ data, error } = await run(POST_COLUMNS));
  }
  reportError('blog_posts.bySlug', error);
  return (data as unknown as BlogPostDetail | null) ?? null;
});

/** Ids of the posts an editor chose as related, in order; empty before 0033 has run. */
export async function getChosenRelated(postId: string): Promise<string[]> {
  const { data } = await supabase
    .from('blog_related_posts')
    .select('related_post_id')
    .eq('post_id', postId)
    .order('sort_order');
  return (data ?? []).map((r) => r.related_post_id as string);
}

export type PublicReview = {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  author_name: string | null;
  reply_body: string | null;
  created_at: string;
  /** Per-aspect ratings (migration 0018). Absent before it is applied, null when skipped. */
  rating_service?: number | null;
  rating_hospitality?: number | null;
  rating_pricing?: number | null;
};

const REVIEW_COLUMNS = 'id, rating, title, body, author_name, reply_body, created_at';
const REVIEW_CRITERIA_COLUMNS = 'rating_service, rating_hospitality, rating_pricing';

/** Approved reviews only — RLS hides pending ones from the public client anyway. */
export async function getApprovedReviews(listingId: string): Promise<PublicReview[]> {
  const run = (columns: string) =>
    supabase
      .from('reviews')
      .select(columns)
      .eq('listing_id', listingId)
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(50);
  let { data, error } = await run(`${REVIEW_COLUMNS}, ${REVIEW_CRITERIA_COLUMNS}`);
  // Before migration 0018 the aspect columns do not exist; read the old shape
  // rather than losing every review on the page.
  if (isMissingColumnError(error)) ({ data, error } = await run(REVIEW_COLUMNS));
  reportError('reviews.select', error);
  return ((data ?? []) as unknown as PublicReview[]).map((r) => ({
    ...r,
    title: maskPhonesInText(r.title),
    body: maskPhonesInText(r.body),
    reply_body: maskPhonesInText(r.reply_body),
  }));
}

/** How many approved reviews gave 1, 2, 3, 4 and 5 stars, in that order. */
export type ReviewBreakdown = [number, number, number, number, number];

/**
 * Counted from the reviews already read when they are all there. Past the 50
 * getApprovedReviews loads, the database counts, one star at a time.
 */
export async function getReviewBreakdown(
  listing: Pick<ListingDetail, 'id' | 'review_count'>,
  loaded: PublicReview[],
): Promise<ReviewBreakdown> {
  const local = (stars: number) => loaded.filter((r) => r.rating === stars).length;
  const count = async (stars: number) => {
    if (listing.review_count <= loaded.length) return local(stars);
    const { count: n, error } = await supabase
      .from('reviews')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', listing.id)
      .eq('status', 'approved')
      .eq('rating', stars);
    reportError('reviews.breakdown', error);
    return n ?? local(stars);
  };
  return Promise.all([count(1), count(2), count(3), count(4), count(5)]);
}

export type ListingAmenity = { id: string; name: string; icon: string | null };

/** The amenities a listing ticked, in the admin's order. */
export async function getListingAmenities(listingId: string): Promise<ListingAmenity[]> {
  const rows = (await readList(
    'listing_amenities.select',
    supabase
      .from('listing_amenities')
      .select('amenities(id, name, icon, sort_order)')
      .eq('listing_id', listingId),
  )) as unknown as { amenities: (ListingAmenity & { sort_order: number }) | null }[];
  return rows
    .flatMap((r) => r.amenities ?? [])
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
}

/**
 * A search-result card (so the shared ListingCard renders it) plus what the
 * listing page's Similar Listings adds: the phone, verification and hours.
 */
export type SimilarListing = ListingCard & {
  phone_primary: string | null;
  verification: string;
  description: string | null;
  website: string | null;
  logo_url: string | null;
  hours: OpeningHour[];
};

const SIMILAR_COLUMNS =
  'id, slug, name, tagline, description, website, phone_primary, category_id, city_id, latitude, longitude, rating_average, review_count, is_featured, verification, published_at';

type SimilarRow = Omit<
  SimilarListing,
  'hours' | 'cover_url' | 'logo_url' | 'distance_km' | 'total_count'
>;

/**
 * Up to `limit` listings like this one: its own category first (same city,
 * then featured, then newest), topped up from the wider category (the parent
 * and its other subcategories) and then from the same city, so a business that
 * is alone in its category still has neighbours. The order is fully determined
 * by the data, so the same listing always shows the same ones. Each top-up is
 * read only when the step before it left room.
 */
export async function getSimilarListings(
  listing: Pick<ListingDetail, 'id' | 'category_id' | 'city_id'>,
  limit = 6,
): Promise<SimilarListing[]> {
  const chosen = new Map<string, SimilarRow>();
  const add = async (column: 'category_id' | 'city_id', values: string[]) => {
    if (chosen.size >= limit || values.length === 0) return;
    const rows = (await readList(
      'public_listings.similar',
      supabase
        .from('public_listings')
        .select(SIMILAR_COLUMNS)
        .in(column, values)
        .neq('id', listing.id)
        .order('published_at', { ascending: false })
        .order('id')
        .limit(24),
    )) as SimilarRow[];
    rows
      .map((row, index) => ({ row, index }))
      .sort(
        (a, b) =>
          Number(b.row.city_id === listing.city_id) - Number(a.row.city_id === listing.city_id) ||
          Number(b.row.is_featured) - Number(a.row.is_featured) ||
          a.index - b.index,
      )
      .forEach(({ row }) => {
        if (chosen.size < limit && !chosen.has(row.id)) chosen.set(row.id, row);
      });
  };

  if (listing.category_id) {
    await add('category_id', [listing.category_id]);
    if (chosen.size < limit) {
      const categories = await getCategories();
      const own = categories.find((c) => c.id === listing.category_id);
      const root = own?.parent_id ?? own?.id;
      await add(
        'category_id',
        categories
          .filter((c) => root && (c.id === root || c.parent_id === root) && c.id !== own?.id)
          .map((c) => c.id),
      );
    }
  }
  if (listing.city_id) await add('city_id', [listing.city_id]);

  const picked = [...chosen.values()].map((row) => ({
    ...row,
    phone_primary: maskPhone(row.phone_primary),
    tagline: maskPhonesInText(row.tagline),
    description: toExcerpt(null, row.description, CARD_TEXT),
    website: row.website?.trim() || null,
  }));
  if (picked.length === 0) return [];

  const [hours, withCovers, logos] = await Promise.all([
    readList(
      'opening_hours.similar',
      supabase
        .from('opening_hours')
        .select('listing_id, day_of_week, opens_at, closes_at, is_closed, is_24h')
        .in(
          'listing_id',
          picked.map((p) => p.id),
        )
        .order('day_of_week'),
    ) as Promise<(OpeningHour & { listing_id: string })[]>,
    attachCovers(picked),
    getCardLogos(picked.map((p) => p.id)),
  ]);
  return withCovers.map((card) => ({
    ...card,
    // Not a search: there is no origin to measure from and no result total.
    distance_km: null,
    total_count: 0,
    logo_url: logos.get(card.id) ?? null,
    hours: hours
      .filter((h) => h.listing_id === card.id)
      .map(({ listing_id, ...h }) => {
        void listing_id;
        return h;
      }),
  }));
}

// ---------------------------------------------------------------------------
// Home page
// ---------------------------------------------------------------------------

/** The card extras search_listings does not return. */
export type ListingHighlight = {
  description: string | null;
  phone: string | null;
  verified: boolean;
  website: string | null;
};

/**
 * Description, phone, website and verification for a handful of cards, in one request.
 * Not wrapped in cache(): it memoises on argument identity, and every caller
 * builds a fresh array.
 */
export async function getListingHighlights(ids: string[]): Promise<Map<string, ListingHighlight>> {
  const out = new Map<string, ListingHighlight>();
  if (ids.length === 0) return out;
  const rows = (await readList(
    'public_listings.highlights',
    supabase
      .from('public_listings')
      .select('id, description, phone_primary, verification, website')
      .in('id', ids),
  )) as {
    id: string;
    description: string | null;
    phone_primary: string | null;
    verification: string | null;
    website: string | null;
  }[];
  for (const row of rows) {
    out.set(row.id, {
      description: toExcerpt(null, row.description, CARD_TEXT),
      phone: maskPhone(row.phone_primary),
      verified: row.verification === 'verified',
      website: row.website?.trim() || null,
    });
  }
  return out;
}

type CountResult = { count: number | null; error: { message: string; code?: string } | null };

/** read() for head-only count queries: the number, or null when the request failed. */
async function readCount(what: string, q: PromiseLike<CountResult>): Promise<number | null> {
  const { count, error } = await q;
  reportError(what, error);
  return error ? null : count;
}

/** Row count only: a HEAD request, so no rows cross the wire. */
const HEAD_COUNT = { count: 'exact', head: true } as const;

/** Per id, so cache() can deduplicate it within a render. */
const countCityListings = cache(async function countCityListings(
  cityId: string,
): Promise<number | null> {
  return readCount(
    'public_listings.countByCity',
    supabase.from('public_listings').select('id', HEAD_COUNT).eq('city_id', cityId),
  );
});

/** Published listings per city. A city whose count failed is left out of the map. */
export async function getCityListingCounts(cityIds: string[]): Promise<Map<string, number>> {
  const counts = await Promise.all(cityIds.map((id) => countCityListings(id)));
  const out = new Map<string, number>();
  cityIds.forEach((id, i) => {
    const n = counts[i];
    if (n !== null) out.set(id, n);
  });
  return out;
}

/**
 * Per category, so cache() can deduplicate it within a render. Matches the
 * same rows as search_listings (0021): a parent also counts listings filed
 * under its children. `childIds` is comma-joined so the cache key is a string.
 */
const countCategoryListings = cache(async function countCategoryListings(
  categoryId: string,
  childIds: string,
): Promise<number | null> {
  const ids = childIds ? `${categoryId},${childIds}` : categoryId;
  return readCount(
    'public_listings.countByCategory',
    supabase
      .from('public_listings')
      .select('id', HEAD_COUNT)
      .or(`category_id.in.(${ids}),subcategory_id.eq.${categoryId}`),
  );
});

/** Published listings per category. A category whose count failed is left out of the map. */
export async function getCategoryListingCounts(
  categoryIds: string[],
): Promise<Map<string, number>> {
  const all = await getCategories();
  const counts = await Promise.all(
    categoryIds.map((id) =>
      countCategoryListings(
        id,
        all
          .filter((c) => c.parent_id === id)
          .map((c) => c.id)
          .join(','),
      ),
    ),
  );
  const out = new Map<string, number>();
  categoryIds.forEach((id, i) => {
    const n = counts[i];
    if (n !== null) out.set(id, n);
  });
  return out;
}

// ---------------------------------------------------------------------------
// Homepage and site chrome
// ---------------------------------------------------------------------------
// Each read below is one bounded GET on the tag-cached anon client, so the
// homepage costs a fixed handful of PostgREST requests per regeneration no
// matter how many sections an editor adds. src/lib/home.ts and
// src/lib/chrome.ts turn these rows into view models.

export type MediaRow = {
  path: string;
  alt: string | null;
  width: number | null;
  height: number | null;
};

export type SectionItemRow = {
  id: string;
  sort_order: number;
  ref_type: string | null;
  ref_id: string | null;
  title: string | null;
  subtitle: string | null;
  body: string | null;
  icon: string | null;
  url: string | null;
  is_enabled: boolean;
  image: MediaRow | null;
};

export type SectionRow = {
  id: string;
  section_key: string;
  section_type: string;
  sort_order: number;
  heading: string | null;
  subheading: string | null;
  body: string | null;
  cta_label: string | null;
  cta_url: string | null;
  background_variant: string | null;
  item_limit: number | null;
  settings: Record<string, unknown> | null;
  image: MediaRow | null;
  items: SectionItemRow[];
};

// The FK names disambiguate media: section_items also joins page_sections to
// media, which PostgREST could otherwise read as a second relationship.
const SECTION_ROW_COLUMNS =
  'id, section_key, section_type, sort_order, heading, subheading, body, cta_label, cta_url, ' +
  'background_variant, item_limit, settings, ' +
  'image:media!page_sections_image_id_fkey(path, alt, width, height), ' +
  'items:section_items(id, sort_order, ref_type, ref_id, title, subtitle, body, icon, url, is_enabled, ' +
  'image:media!section_items_image_id_fkey(path, alt, width, height)), ' +
  'pages!inner(slug)';

/**
 * Every enabled section of a page with its image and items, in one request.
 * Cached under pg:page_sections, so section and item edits must update that tag.
 */
export const getSectionRows = cache(async function getSectionRows(
  slug: string,
): Promise<SectionRow[]> {
  const rows = await readList(
    'page_sections.withItems',
    supabase
      .from('page_sections')
      .select(SECTION_ROW_COLUMNS)
      .eq('pages.slug', slug)
      .eq('is_enabled', true)
      .order('sort_order')
      .order('sort_order', { referencedTable: 'section_items' })
      .limit(40),
  );
  return rows.map((row) => {
    const { pages, items, ...rest } = row as unknown as SectionRow & { pages: unknown };
    void pages;
    return {
      ...rest,
      items: (items ?? []).filter((i) => i.is_enabled).sort((a, b) => a.sort_order - b.sort_order),
    };
  });
});

/** Media rows by id — the header and footer logos. */
export const getMediaByIds = cache(async function getMediaByIds(
  ids: string[],
): Promise<(MediaRow & { id: string })[]> {
  if (ids.length === 0) return [];
  return readList(
    'media.byIds',
    supabase.from('media').select('id, path, alt, width, height').in('id', ids).limit(ids.length),
  );
});

/** Approved listings by id, in the same shape search_listings returns (for pinned cards). */
export async function getListingCardsByIds(ids: string[]): Promise<ListingCard[]> {
  if (ids.length === 0) return [];
  const rows = await readList<Omit<ListingCard, 'distance_km' | 'total_count'>>(
    'public_listings.byIds',
    supabase
      .from('public_listings')
      .select(
        'id, slug, name, tagline, category_id, city_id, latitude, longitude, rating_average, review_count, is_featured, published_at',
      )
      .in('id', ids)
      .limit(ids.length),
  );
  const byId = new Map(rows.map((r) => [r.id, r]));
  const ordered = ids.flatMap((id) => {
    const r = byId.get(id);
    return r ? [{ ...r, distance_km: null, total_count: rows.length }] : [];
  });
  return attachCovers(ordered);
}

export type CardExtras = { id: string; phone_primary: string | null; excerpt: string | null };

/** Phone and a 200-character excerpt per card, from the public_listing_cards view (0021). */
export async function getCardExtras(ids: string[]): Promise<CardExtras[]> {
  if (ids.length === 0) return [];
  const rows = (await readList(
    'public_listing_cards.select',
    supabase
      .from('public_listing_cards')
      .select('id, phone_primary, excerpt')
      .in('id', ids)
      .limit(ids.length),
  )) as CardExtras[];
  return rows.map((row) => ({ ...row, phone_primary: maskPhone(row.phone_primary) }));
}

/** Logo per listing, for the round badge on a card. Covers come from attachCovers. */
export async function getCardLogos(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  // PostgREST's inferred type calls the embedded media an array; it is a single
  // row (listing_images.media_id is a many-to-one foreign key).
  const rows = (await readList(
    'listing_images.logos',
    supabase
      .from('listing_images')
      .select('listing_id, media(path)')
      .eq('kind', 'logo')
      .in('listing_id', ids)
      .limit(ids.length),
  )) as unknown as { listing_id: string; media: { path: string } | null }[];
  return new Map(rows.flatMap((r) => (r.media ? [[r.listing_id, mediaUrl(r.media.path)]] : [])));
}

/** Opening hours for several listings at once (7 rows each at most). */
export async function getHoursFor(
  ids: string[],
): Promise<(OpeningHour & { listing_id: string })[]> {
  if (ids.length === 0) return [];
  return readList(
    'opening_hours.forCards',
    supabase
      .from('opening_hours')
      .select('listing_id, day_of_week, opens_at, closes_at, is_closed, is_24h')
      .in('listing_id', ids)
      .order('day_of_week')
      .limit(ids.length * 7),
  );
}

export type PostCardRow = {
  id: string;
  slug: string;
  title: string;
  standfirst: string | null;
  read_minutes: number | null;
  published_at: string | null;
  is_featured: boolean;
  category_id: string | null;
  category: { name: string } | null;
  cover: MediaRow | null;
};

/** Latest published posts, or the given posts in the given order, with cover and category. */
export async function getPostCards({
  limit,
  ids,
}: {
  limit: number;
  ids?: string[];
}): Promise<PostCardRow[]> {
  let q = supabase
    .from('blog_posts')
    .select(
      'id, slug, title, standfirst, read_minutes, published_at, is_featured, category_id, ' +
        'category:blog_categories!blog_posts_category_id_fkey(name), ' +
        'cover:media!blog_posts_cover_fk(path, alt, width, height)',
    )
    .eq('is_published', true);
  q = ids?.length ? q.in('id', ids) : q.order('published_at', { ascending: false });
  const rows = await readList<PostCardRow>(
    'blog_posts.cards',
    q.limit(ids?.length ? ids.length : limit) as unknown as PromiseLike<Result<PostCardRow[]>>,
  );
  if (!ids?.length) return rows;
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.flatMap((id) => {
    const r = byId.get(id);
    return r ? [r] : [];
  });
}

/** Site-wide rating: the review-weighted average over every rated listing. */
export type ReviewSummary = { average: number; count: number };

/**
 * sum(rating_average × review_count) / sum(review_count) over rated listings.
 * Each rating_average is already rounded to one decimal (numeric(2,1)), so the
 * result can be off by at most 0.05. Null when nothing is rated or the read
 * fails, so the page hides the rating instead of printing one.
 */
export const getReviewSummary = cache(
  async function getReviewSummary(): Promise<ReviewSummary | null> {
    const rows = (await readList(
      'public_listings.reviewSummary',
      supabase
        .from('public_listings')
        .select('rating_average, review_count')
        .gt('review_count', 0)
        .order('review_count', { ascending: false })
        .order('id')
        // 1000 is Supabase's default max rows per request (PostgREST max-rows);
        // asking for more is silently capped there. Most-reviewed first, so past
        // the cap the listings left out are the ones that weigh least.
        .limit(1000),
    )) as { rating_average: number | string | null; review_count: number | string }[];
    let weighted = 0;
    let count = 0;
    for (const row of rows) {
      // numeric columns can arrive as strings; Number(null) would be 0, not missing.
      const average = row.rating_average === null ? NaN : Number(row.rating_average);
      const reviews = Number(row.review_count);
      if (!Number.isFinite(average) || !Number.isFinite(reviews) || reviews <= 0) continue;
      weighted += average * reviews;
      count += reviews;
    }
    return count > 0 ? { average: weighted / count, count } : null;
  },
);
