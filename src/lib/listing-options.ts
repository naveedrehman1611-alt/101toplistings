import 'server-only';
import { createClient } from './supabase-server';
import { mediaUrl } from './media';
import { isMissingColumnError } from './review-criteria';
import type { SupabaseClient } from '@supabase/supabase-js';

export type Option = { id: string; name: string };
export type ListingFormOptions = {
  /** Top-level categories, each with its subcategories in their set order. */
  categories: (Option & { children: Option[] })[];
  countries: Option[];
  regions: (Option & { country_id: string })[];
  cities: (Option & { region_id: string })[];
  amenities: Option[];
};

/** Rows read per request: Supabase returns at most 1,000 at a time. */
const PAGE = 1000;

async function readAll<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(`Could not load the form's lists: ${error.message}`);
    rows.push(...((data ?? []) as T[]));
    if (((data ?? []) as T[]).length < PAGE) return rows;
  }
}

/** Everything the listing form offers to choose from. */
export async function getListingFormOptions(): Promise<ListingFormOptions> {
  const supabase = await createClient();
  const [categories, countries, regions, cities, amenities] = await Promise.all([
    readAll<Option & { parent_id: string | null }>((a, b) =>
      supabase
        .from('categories')
        .select('id, name, parent_id')
        .order('sort_order')
        .order('name')
        .order('id')
        .range(a, b),
    ),
    readAll<Option>((a, b) =>
      supabase.from('countries').select('id, name').order('name').order('id').range(a, b),
    ),
    readAll<Option & { country_id: string }>((a, b) =>
      supabase.from('regions').select('id, name, country_id').order('name').order('id').range(a, b),
    ),
    readAll<Option & { region_id: string }>((a, b) =>
      supabase.from('cities').select('id, name, region_id').order('name').order('id').range(a, b),
    ),
    readAll<Option>((a, b) =>
      supabase
        .from('amenities')
        .select('id, name')
        .order('sort_order')
        .order('name')
        .order('id')
        .range(a, b),
    ),
  ]);
  return {
    categories: categories
      .filter((c) => !c.parent_id)
      .map((c) => ({
        id: c.id,
        name: c.name,
        children: categories
          .filter((x) => x.parent_id === c.id)
          .map(({ id, name }) => ({ id, name })),
      })),
    countries,
    regions,
    cities,
    amenities,
  };
}

export type EditableListing = {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  category_id: string | null;
  phone_primary: string | null;
  phone_secondary: string | null;
  whatsapp?: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  postal_code: string | null;
  country_id: string | null;
  region_id: string | null;
  city_id: string | null;
  area_id: string | null;
  requested_country?: string | null;
  requested_region?: string | null;
  requested_city?: string | null;
  google_maps_url?: string | null;
  latitude: number | null;
  longitude: number | null;
  services?: string[] | null;
  social_links: unknown;
  status: string;
  verification: string;
  is_featured: boolean;
  /** Added by migration 0040: the links are on the public page. Staff only. */
  show_social?: boolean;
  seo_title: string | null;
  seo_description: string | null;
  owner_user_id: string | null;
  rejection_note: string | null;
};

export type EditableHour = {
  day_of_week: number;
  opens_at: string | null;
  closes_at: string | null;
  is_closed: boolean;
  is_24h: boolean;
};

export type SavedImage = { id: string; kind: 'logo' | 'cover' | 'gallery'; url: string };

export type ListingToEdit = {
  listing: EditableListing;
  hours: EditableHour[];
  amenities: string[];
  images: SavedImage[];
};

const COLUMNS =
  'id, name, slug, tagline, description, category_id, phone_primary, phone_secondary, email, website, address, postal_code, country_id, region_id, city_id, area_id, latitude, longitude, social_links, status, verification, is_featured, seo_title, seo_description, owner_user_id, rejection_note';
/** Added by migrations 0030 and 0040. */
const NEW_COLUMNS =
  'whatsapp, services, google_maps_url, requested_country, requested_region, requested_city, show_social';

/** One listing with everything its form shows; null when there is none the reader may see. */
export async function getListingToEdit(
  supabase: SupabaseClient,
  id: string,
): Promise<ListingToEdit | null> {
  const read = (columns: string) =>
    supabase.from('listings').select(columns).eq('id', id).maybeSingle();
  const [first, hours, amenities, images] = await Promise.all([
    read(`${COLUMNS}, ${NEW_COLUMNS}`),
    supabase
      .from('opening_hours')
      .select('day_of_week, opens_at, closes_at, is_closed, is_24h')
      .eq('listing_id', id),
    supabase.from('listing_amenities').select('amenity_id').eq('listing_id', id),
    supabase
      .from('listing_images')
      .select('id, kind, media(path)')
      .eq('listing_id', id)
      .order('sort_order')
      .order('id'),
  ]);
  const { data, error } = isMissingColumnError(first.error) ? await read(COLUMNS) : first;
  // Shown empty, any of these would be saved back empty, so a failed read stops here.
  const failed = error ?? hours.error ?? amenities.error ?? images.error;
  if (failed) throw new Error(`Could not load the listing: ${failed.message}`);
  if (!data) return null;
  return {
    listing: data as unknown as EditableListing,
    hours: (hours.data ?? []) as EditableHour[],
    amenities: (amenities.data ?? []).map((a) => a.amenity_id as string),
    images: ((images.data ?? []) as unknown as (SavedImage & { media: { path: string } | null })[])
      .filter((i) => i.media)
      .map((i) => ({ id: i.id, kind: i.kind, url: mediaUrl(i.media!.path) })),
  };
}
