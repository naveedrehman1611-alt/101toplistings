import type { ListingDetail } from '@/lib/queries';

type Placed = Pick<ListingDetail, 'address' | 'latitude' | 'longitude' | 'google_maps_url'>;

/** Real coordinates only: both present and on the globe. */
export function coordinates(lat: number | null, lng: number | null) {
  if (lat == null || lng == null) return null;
  const la = Number(lat);
  const lo = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) {
    return null;
  }
  return { lat: la, lng: lo };
}

/** The address with a place (city or country) added, unless the address already names it. */
export function fullAddress(address: string | null, place: string | null): string | null {
  const a = address?.trim();
  if (!a) return null;
  const p = place?.trim();
  return p && !a.toLowerCase().includes(p.toLowerCase()) ? `${a}, ${p}` : a;
}

/**
 * Where "Get directions" goes: the business's own Google Maps link, else its
 * coordinates, else its written address with the city and country, so a bare
 * street name is not matched somewhere else. Null when none of them is known.
 */
export function directionsHref(
  listing: Placed,
  cityName: string | null,
  countryName: string | null,
): string | null {
  const own = listing.google_maps_url?.trim();
  if (own && /^https:\/\//i.test(own)) return own;
  const at = coordinates(listing.latitude, listing.longitude);
  const destination = at
    ? `${at.lat.toFixed(6)},${at.lng.toFixed(6)}`
    : fullAddress(fullAddress(listing.address, cityName), countryName);
  return destination
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`
    : null;
}

/** A link target plus a short label: the hostname without "www.", or the raw value. */
export function externalLink(raw: string): { href: string; host: string } {
  const href = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    return { href, host: new URL(href).hostname.replace(/^www\./i, '') };
  } catch {
    return { href, host: raw };
  }
}

/** Links that spell out a phone number (tel:, wa.me and WhatsApp's own hosts). */
const PHONE_LINK = /^(tel:|(https?:\/\/)?(wa\.me|([\w-]+\.)?whatsapp\.com)\b)/i;

/** The business's own site, or null without one or when it is a phone link. */
export function websiteLink(website: string | null): { href: string; host: string } | null {
  const raw = website?.trim();
  return raw && !PHONE_LINK.test(raw) ? externalLink(raw) : null;
}

/** Social profiles with a usable address; phone links are left out, as numbers stay masked. */
export function socialLinks(value: unknown): { href: string; label: string }[] {
  // social_links is jsonb: keep only entries that really carry a URL.
  return (Array.isArray(value) ? value : []).flatMap((s) => {
    const url = typeof s?.url === 'string' ? s.url.trim() : '';
    if (!url || PHONE_LINK.test(url)) return [];
    const link = externalLink(url);
    const label = typeof s.label === 'string' ? s.label.trim() : '';
    return [{ href: link.href, label: label || link.host }];
  });
}
