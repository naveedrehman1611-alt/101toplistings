/**
 * The time zone a business keeps its opening hours in, from its country and,
 * where a country spans several zones, its state. No runtime imports, so it can
 * be used anywhere. Unknown places give null, and "open now" is then left out
 * rather than guessed.
 */

const BY_COUNTRY: Record<string, string> = {
  argentina: 'America/Argentina/Buenos_Aires',
  australia: 'Australia/Sydney',
  austria: 'Europe/Vienna',
  bangladesh: 'Asia/Dhaka',
  belgium: 'Europe/Brussels',
  brazil: 'America/Sao_Paulo',
  canada: 'America/Toronto',
  china: 'Asia/Shanghai',
  colombia: 'America/Bogota',
  'czech-republic': 'Europe/Prague',
  denmark: 'Europe/Copenhagen',
  egypt: 'Africa/Cairo',
  france: 'Europe/Paris',
  germany: 'Europe/Berlin',
  greece: 'Europe/Athens',
  'hong-kong': 'Asia/Hong_Kong',
  india: 'Asia/Kolkata',
  indonesia: 'Asia/Jakarta',
  ireland: 'Europe/Dublin',
  israel: 'Asia/Jerusalem',
  italy: 'Europe/Rome',
  japan: 'Asia/Tokyo',
  kenya: 'Africa/Nairobi',
  kuwait: 'Asia/Kuwait',
  lithuania: 'Europe/Vilnius',
  malaysia: 'Asia/Kuala_Lumpur',
  mexico: 'America/Mexico_City',
  morocco: 'Africa/Casablanca',
  namibia: 'Africa/Windhoek',
  netherlands: 'Europe/Amsterdam',
  'new-zealand': 'Pacific/Auckland',
  nigeria: 'Africa/Lagos',
  norway: 'Europe/Oslo',
  oman: 'Asia/Muscat',
  pakistan: 'Asia/Karachi',
  philippines: 'Asia/Manila',
  poland: 'Europe/Warsaw',
  portugal: 'Europe/Lisbon',
  qatar: 'Asia/Qatar',
  russia: 'Europe/Moscow',
  'saudi-arabia': 'Asia/Riyadh',
  serbia: 'Europe/Belgrade',
  singapore: 'Asia/Singapore',
  'south-africa': 'Africa/Johannesburg',
  'south-korea': 'Asia/Seoul',
  spain: 'Europe/Madrid',
  sweden: 'Europe/Stockholm',
  switzerland: 'Europe/Zurich',
  thailand: 'Asia/Bangkok',
  turkey: 'Europe/Istanbul',
  'united-arab-emirates': 'Asia/Dubai',
  'united-kingdom': 'Europe/London',
  'united-states': 'America/New_York',
  vietnam: 'Asia/Ho_Chi_Minh',
};

/** States outside their country's zone above, by lower-case name; the largest zone of each. */
const BY_REGION: Record<string, Record<string, string>> = {
  australia: {
    queensland: 'Australia/Brisbane',
    'south australia': 'Australia/Adelaide',
    'western australia': 'Australia/Perth',
    'northern territory': 'Australia/Darwin',
    tasmania: 'Australia/Hobart',
  },
  brazil: { amazonas: 'America/Manaus', 'mato grosso': 'America/Cuiaba' },
  canada: {
    alberta: 'America/Edmonton',
    'british columbia': 'America/Vancouver',
    manitoba: 'America/Winnipeg',
    saskatchewan: 'America/Regina',
    'nova scotia': 'America/Halifax',
    'new brunswick': 'America/Halifax',
    'prince edward island': 'America/Halifax',
    'newfoundland and labrador': 'America/St_Johns',
  },
  indonesia: { 'west nusa tenggara': 'Asia/Makassar', bali: 'Asia/Makassar' },
  'united-states': {
    ...zone('America/Chicago', [
      'alabama',
      'arkansas',
      'illinois',
      'iowa',
      'kansas',
      'louisiana',
      'minnesota',
      'mississippi',
      'missouri',
      'nebraska',
      'north dakota',
      'oklahoma',
      'south dakota',
      'tennessee',
      'texas',
      'wisconsin',
    ]),
    ...zone('America/Denver', ['colorado', 'montana', 'new mexico', 'utah', 'wyoming']),
    ...zone('America/Los_Angeles', ['california', 'nevada', 'oregon', 'washington']),
    arizona: 'America/Phoenix',
    idaho: 'America/Boise',
    alaska: 'America/Anchorage',
    hawaii: 'Pacific/Honolulu',
  },
};

function zone(name: string, regions: string[]): Record<string, string> {
  return Object.fromEntries(regions.map((r) => [r, name]));
}

export function placeTimeZone(
  countrySlug: string | null | undefined,
  regionName?: string | null,
): string | null {
  if (!countrySlug) return null;
  const region = regionName?.trim().toLowerCase();
  return (region && BY_REGION[countrySlug]?.[region]) || BY_COUNTRY[countrySlug] || null;
}
