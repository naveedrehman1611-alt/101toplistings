import 'server-only';
import { coverUrls, getCardLogos, reportError } from './queries';
import { maskPhone } from './phone';
import { supabase } from './supabase';

/** Cards on one slide, and the most a list shows: three slides, so three dots. */
export const PER_SLIDE = 6;
export const MAX_CARDS = PER_SLIDE * 3;

/** A listing carries the "New" badge for this many days after it first goes live. */
const NEW_DAYS = 7;
/** Shown under "New" when nothing went live in that time. */
const FALLBACK_NEW = 6;

export type HomeCard = {
  id: string;
  slug: string;
  name: string;
  category: string | null;
  city: string | null;
  place: string | null;
  cover: string | null;
  logo: string | null;
  /** Already masked: the whole number never leaves the server. */
  phone: string | null;
  featured: boolean;
  verified: boolean;
  isNew: boolean;
  /** Null without an approved review. */
  rating: { average: string; count: number } | null;
};

export const HOME_LISTS = ['all', 'featured', 'verified', 'recent'] as const;
export type HomeList = (typeof HOME_LISTS)[number];

export type HomeListings = {
  /** Every card once, by id; the lists below refer to them. */
  cards: Record<string, HomeCard>;
  lists: Record<HomeList, string[]>;
};

type Row = {
  id: string;
  slug: string;
  name: string;
  category_id: string | null;
  city_id: string | null;
  phone_primary: string | null;
  website: string | null;
  is_featured: boolean;
  verification: string;
  rating_average: number | null;
  review_count: number;
  published_at: string | null;
  created_at: string;
};

const COLUMNS =
  'id, slug, name, category_id, city_id, phone_primary, website, is_featured, verification, rating_average, review_count, published_at, created_at';

/** Hosts many businesses share: the page on them is the business, not the domain. */
const SHARED_HOSTS =
  /(^|\.)(facebook|fb|instagram|linkedin|twitter|x|youtube|tiktok|pinterest|threads|linktr|google|goo|bit|wa|whatsapp|t|yelp|etsy|github|notion|carrd|beacons)\.(com|ee|gl|ly|me|io|site|co|page|ai)$/;

/** What makes two listings the same business: one website, or one name when there is none. */
export function businessKey(l: { name: string; website: string | null }): string {
  const name = `name:${l.name.trim().toLowerCase().replace(/\s+/g, ' ')}`;
  const site = l.website?.trim();
  if (!site) return name;
  try {
    const url = new URL(/^https?:\/\//i.test(site) ? site : `https://${site}`);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (!host.includes('.')) return name;
    if (!SHARED_HOSTS.test(host)) return `site:${host}`;
    return `page:${host}${url.pathname.replace(/\/+$/, '').toLowerCase()}${url.search}`;
  } catch {
    return name;
  }
}

/** Keeps the first listing of each business, up to `max`; `seen` carries over between lists. */
export function onePerBusiness<T extends { name: string; website: string | null }>(
  rows: T[],
  max: number,
  seen = new Set<string>(),
): T[] {
  const out: T[] = [];
  for (const row of rows) {
    if (out.length >= max) break;
    const key = businessKey(row);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

/**
 * Deals featured and verified listings over the slides in turn and fills the
 * rest with the newest, so the first slide always has the listing that just
 * went live. Every slide but the last is full.
 */
export function mixSlides<T>(featured: T[], verified: T[], newest: T[]): T[] {
  const total = Math.min(featured.length + verified.length + newest.length, MAX_CARDS);
  const slides: T[][] = Array.from({ length: Math.ceil(total / PER_SLIDE) }, () => []);
  const room = (i: number) =>
    (i === slides.length - 1 ? total - PER_SLIDE * i : PER_SLIDE) - slides[i]!.length;
  for (const kind of [featured, verified]) {
    kind.forEach((row, i) => {
      for (let step = 0; step < slides.length; step++) {
        const at = (i + step) % slides.length;
        if (room(at) > 0) {
          slides[at]!.push(row);
          return;
        }
      }
    });
  }
  let next = 0;
  slides.forEach((slide, i) => {
    for (let free = room(i); free > 0 && next < newest.length; free--) slide.push(newest[next++]!);
  });
  return slides.flat();
}

type Names = {
  categories: Map<string, string>;
  cities: Map<string, string>;
  /** Country name by city id. */
  countries: Map<string, string>;
};

/**
 * The homepage's listings: a mix for "All", then featured, verified and new on
 * their own, each at most MAX_CARDS and with one card per business. Null when
 * the directory could not be read.
 */
export async function getHomeListings(
  names: Names,
  counts: { featured: number; verified: number },
): Promise<HomeListings | null> {
  // Wider than what is shown, so repeats of a business leave enough others.
  const newestFirst = () =>
    supabase
      .from('public_listings')
      .select(COLUMNS)
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(MAX_CARDS * 4);
  const [newest, featured, reviewed, verified] = await Promise.all([
    newestFirst(),
    newestFirst().eq('is_featured', true),
    newestFirst().eq('verification', 'verified').gt('review_count', 0),
    newestFirst().eq('verification', 'verified').eq('review_count', 0),
  ]);
  const error = newest.error ?? featured.error ?? reviewed.error ?? verified.error;
  if (error) {
    reportError('public_listings.home', error);
    return null;
  }

  const since = Date.now() - NEW_DAYS * 24 * 60 * 60 * 1000;
  const isNew = (l: Row) => l.published_at !== null && Date.parse(l.published_at) >= since;
  const all = (newest.data ?? []) as Row[];
  const star = (featured.data ?? []) as Row[];
  // Reviewed businesses first, so a customer's word is what people see first.
  const checked = [...(reviewed.data ?? []), ...(verified.data ?? [])] as Row[];

  const seen = new Set<string>();
  const pickedFeatured = onePerBusiness(star, counts.featured, seen);
  const pickedVerified = onePerBusiness(checked, counts.verified, seen);
  const pickedNewest = onePerBusiness(
    all,
    MAX_CARDS - pickedFeatured.length - pickedVerified.length,
    seen,
  );
  const fresh = onePerBusiness(all.filter(isNew), MAX_CARDS);

  const rows: Record<HomeList, Row[]> = {
    all: mixSlides(pickedFeatured, pickedVerified, pickedNewest),
    featured: onePerBusiness(star, MAX_CARDS),
    verified: onePerBusiness(checked, MAX_CARDS),
    recent: fresh.length ? fresh : onePerBusiness(all, FALLBACK_NEW),
  };

  const byId = new Map(HOME_LISTS.flatMap((k) => rows[k].map((l) => [l.id, l] as const)));
  const ids = [...byId.keys()];
  const [covers, logos] = await Promise.all([coverUrls(ids), getCardLogos(ids)]);

  const cards: Record<string, HomeCard> = {};
  for (const l of byId.values()) {
    const city = l.city_id ? (names.cities.get(l.city_id) ?? null) : null;
    const country = l.city_id ? names.countries.get(l.city_id) : undefined;
    cards[l.id] = {
      id: l.id,
      slug: l.slug,
      name: l.name,
      category: l.category_id ? (names.categories.get(l.category_id) ?? null) : null,
      city,
      place: city ? [city, country].filter(Boolean).join(', ') : null,
      cover: covers.get(l.id) ?? null,
      logo: logos.get(l.id) ?? null,
      phone: maskPhone(l.phone_primary),
      featured: l.is_featured,
      verified: l.verification === 'verified',
      isNew: isNew(l),
      rating:
        l.rating_average !== null && l.review_count > 0
          ? { average: Number(l.rating_average).toFixed(1), count: l.review_count }
          : null,
    };
  }
  return {
    cards,
    lists: {
      all: rows.all.map((l) => l.id),
      featured: rows.featured.map((l) => l.id),
      verified: rows.verified.map((l) => l.id),
      recent: rows.recent.map((l) => l.id),
    },
  };
}
