import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { FormError, num, required, slugify, text, uuid } from './form-data';
import {
  DESCRIPTION_MAX,
  OTHER,
  SOCIALS,
  checkListingForm,
  cleanServices,
  googleMapsUrl,
  webAddress,
  type FieldErrors,
  type SiteReviewStep,
} from './listing-rules';

export type ListingForm = {
  row: Record<string, unknown> & {
    name: string;
    city_id: string | null;
    category_id: string | null;
  };
  hours: HoursRow[];
  amenities: string[];
};

/** Every problem with a form at once, each under the name of its field. */
export class ListingFormError extends FormError {
  constructor(readonly fields: FieldErrors) {
    super(Object.values(fields)[0] ?? 'Check the form.');
  }
}

const invalid = (field: string, message: string) => new ListingFormError({ [field]: message });

/**
 * Reads the listing form shared by the admin and the owner dashboard, checking
 * the same rules as the browser (listing-rules.ts) plus what only the database
 * knows: that the subcategory belongs to the category, the city to the state
 * and the state to the country. Only the fields both may edit are read here;
 * status, verification and featured are staff-only and handled by that action.
 *
 * `complete: false` is a draft: the name is enough, the rest may be empty.
 */
export async function parseListingForm(
  fd: FormData,
  supabase: SupabaseClient,
  {
    complete,
    terms,
    siteReview,
  }: { complete: boolean; terms: boolean; siteReview?: SiteReviewStep | null },
): Promise<ListingForm> {
  const parentId = uuid(fd, 'category_parent');
  const childId = uuid(fd, 'category_id');
  const amenities = [...new Set(fd.getAll('amenities').filter((v) => typeof v === 'string'))];
  if (amenities.some((id) => !UUID.test(id))) throw invalid('amenities', 'Choose from the list.');

  const [children, known] = await Promise.all([
    parentId
      ? supabase
          .from('categories')
          .select('id, parent_id')
          .or(`id.eq.${parentId},parent_id.eq.${parentId}`)
      : null,
    amenities.length ? supabase.from('amenities').select('id').in('id', amenities) : null,
  ]);
  if (children?.error) throw children.error;
  if (known?.error) throw known.error;
  const family = children?.data ?? [];
  // A category without subcategories can be chosen on its own.
  const alone = parentId && family.length === 1 ? [parentId] : [];

  const errors = checkListingForm(fd, { complete, terms, siteReview, openCategories: alone });
  if (Object.keys(errors).length) throw new ListingFormError(errors);
  if (parentId && !family.some((c) => c.id === parentId && !c.parent_id)) {
    throw invalid('category_parent', 'That category no longer exists. Choose another.');
  }
  if (childId && !family.some((c) => c.id === childId && c.parent_id === parentId)) {
    throw invalid('category_id', 'Choose a subcategory of the chosen category.');
  }
  if (known && known.data.length !== amenities.length) {
    throw invalid('amenities', 'One of the amenities no longer exists. Reload the page.');
  }

  const website = text(fd, 'website', 300);
  const maps = text(fd, 'google_maps_url', 1000);
  return {
    row: {
      name: required(fd, 'name', 'Business name', 200),
      tagline: text(fd, 'tagline', 200),
      description:
        text(fd, 'description')?.replace(/\r\n?/g, '\n').slice(0, DESCRIPTION_MAX) ?? null,
      // The subcategory, as every listing is filed under one category; a draft
      // may stop at the category.
      category_id: childId ?? parentId,
      ...(await parsePlace(fd, supabase)),
      address: text(fd, 'address', 300),
      postal_code: text(fd, 'postal_code', 20),
      google_maps_url: maps ? googleMapsUrl(maps) : null,
      latitude: num(fd, 'latitude', 'Latitude'),
      longitude: num(fd, 'longitude', 'Longitude'),
      phone_primary: text(fd, 'phone_primary', 40),
      phone_secondary: text(fd, 'phone_secondary', 40),
      whatsapp: text(fd, 'whatsapp', 40),
      email: text(fd, 'email', 200),
      website: website ? webAddress(website) : null,
      services: cleanServices(fd.getAll('services').filter((v) => typeof v === 'string')),
      social_links: SOCIALS.flatMap(({ key, label }) => {
        const url = text(fd, `social_${key}`, 300);
        return url ? [{ label, url: webAddress(url) }] : [];
      }),
      updated_at: new Date().toISOString(),
    },
    hours: parseHours(fd),
    amenities,
  };
}

/**
 * The chosen place. A level left on "Other" is saved as the text the person
 * typed, for staff to match to a real city; the levels above it keep their id.
 */
async function parsePlace(fd: FormData, supabase: SupabaseClient) {
  const pick = (key: string) => (text(fd, key, 64) === OTHER ? OTHER : uuid(fd, key));
  const country = pick('country_id');
  const region = country === OTHER ? OTHER : country && pick('region_id');
  const city = region === OTHER ? OTHER : region && pick('city_id');
  const id = (v: string | null) => (v === OTHER ? null : v);

  if (id(region)) {
    const { data } = await supabase
      .from('regions')
      .select('country_id')
      .eq('id', region)
      .maybeSingle();
    if (data?.country_id !== country)
      throw invalid('region_id', 'Choose a state of the chosen country.');
  }
  if (id(city)) {
    const { data } = await supabase.from('cities').select('region_id').eq('id', city).maybeSingle();
    if (data?.region_id !== region) throw invalid('city_id', 'Choose a city of the chosen state.');
  }
  return {
    country_id: id(country),
    region_id: id(region),
    city_id: id(city),
    requested_country: country === OTHER ? text(fd, 'requested_country', 100) : null,
    requested_region: region === OTHER ? text(fd, 'requested_region', 100) : null,
    requested_city: city === OTHER ? text(fd, 'requested_city', 100) : null,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The address to save, or null when empty; throws when it is not a web address. */
export function normaliseUrl(v: string | null): string | null {
  if (!v) return null;
  const url = webAddress(v);
  if (!url) throw new FormError('That website address does not look right.');
  return url;
}

/**
 * A slug that is free right now. Two owners naming their shop the same thing
 * is ordinary, so a clash gets a numeric suffix instead of an error.
 */
export async function freeSlug(
  supabase: SupabaseClient,
  wanted: string,
  exceptId?: string,
): Promise<string> {
  const base = slugify(wanted) || 'business';
  for (let i = 1; i < 50; i++) {
    const candidate = i === 1 ? base : `${base}-${i}`;
    let q = supabase.from('listings').select('id').eq('slug', candidate);
    if (exceptId) q = q.neq('id', exceptId);
    const { data } = await q.limit(1);
    if (!data || data.length === 0) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export type HoursRow = {
  day_of_week: number;
  opens_at: string | null;
  closes_at: string | null;
  is_closed: boolean;
  is_24h: boolean;
};

/**
 * Reads the 7-day hours grid. A day left on "not set" produces no row, and if
 * every day is unset the section is simply absent on the page (variation 8).
 */
export function parseHours(fd: FormData): HoursRow[] {
  const rows: HoursRow[] = [];
  for (let d = 0; d < 7; d++) {
    const mode = text(fd, `h${d}_mode`, 10);
    if (!mode) continue;
    if (mode === 'closed') {
      rows.push({
        day_of_week: d,
        opens_at: null,
        closes_at: null,
        is_closed: true,
        is_24h: false,
      });
    } else if (mode === '24h') {
      rows.push({
        day_of_week: d,
        opens_at: null,
        closes_at: null,
        is_closed: false,
        is_24h: true,
      });
    } else if (mode === 'hours') {
      const opens = text(fd, `h${d}_open`, 8);
      const closes = text(fd, `h${d}_close`, 8);
      if (!opens || !closes || !/^\d{2}:\d{2}/.test(opens) || !/^\d{2}:\d{2}/.test(closes)) {
        throw new FormError('Give both an opening and a closing time for each open day.');
      }
      rows.push({
        day_of_week: d,
        opens_at: opens,
        closes_at: closes,
        is_closed: false,
        is_24h: false,
      });
    } else {
      throw new FormError('Unknown opening-hours option.');
    }
  }
  return rows;
}

/** Replaces a listing's hours with the submitted grid. */
export async function writeHours(supabase: SupabaseClient, listingId: string, rows: HoursRow[]) {
  const del = await supabase.from('opening_hours').delete().eq('listing_id', listingId);
  if (del.error) throw del.error;
  if (rows.length === 0) return;
  const ins = await supabase
    .from('opening_hours')
    .insert(rows.map((r) => ({ ...r, listing_id: listingId })));
  if (ins.error) throw ins.error;
}

/** Replaces a listing's amenities with the ticked ones. */
export async function writeAmenities(supabase: SupabaseClient, listingId: string, ids: string[]) {
  const del = await supabase.from('listing_amenities').delete().eq('listing_id', listingId);
  if (del.error) throw del.error;
  if (ids.length === 0) return;
  const ins = await supabase
    .from('listing_amenities')
    .insert(ids.map((amenity_id) => ({ listing_id: listingId, amenity_id })));
  if (ins.error) throw ins.error;
}
