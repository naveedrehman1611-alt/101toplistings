/**
 * What the listing form accepts. Shared by the browser, which shows the message
 * under the field, and the server, which checks the same form again whatever
 * the browser did. No imports, so both sides can use it.
 */

export const DESCRIPTION_MIN = 80;
export const DESCRIPTION_MAX = 1500;
export const MAX_SERVICES = 15;
export const SERVICE_MAX_LENGTH = 60;

/** The value of the last option of the country, state and city lists. */
export const OTHER = 'other';

/** The profiles a listing can link to; a link must be on that network's own site. */
export const SOCIALS = [
  { key: 'facebook', label: 'Facebook', hosts: ['facebook.com', 'fb.com', 'fb.me'] },
  { key: 'instagram', label: 'Instagram', hosts: ['instagram.com'] },
  { key: 'linkedin', label: 'LinkedIn', hosts: ['linkedin.com', 'lnkd.in'] },
  { key: 'x', label: 'X', hosts: ['x.com', 'twitter.com'] },
  { key: 'youtube', label: 'YouTube', hosts: ['youtube.com', 'youtu.be'] },
  { key: 'tiktok', label: 'TikTok', hosts: ['tiktok.com'] },
] as const;

/** Field name -> message, in no particular order; the page shows them where the fields are. */
export type FieldErrors = Record<string, string>;

const value = (fd: FormData, key: string): string => {
  const v = fd.get(key);
  // A form is posted with CRLF line ends, which would count twice.
  return typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : '';
};

const digits = (v: string) => v.replace(/\D/g, '').length;

/** The address as it will be saved, "https://" added when missing; null when it is not a web address. */
export function webAddress(raw: string): string | null {
  const v = raw.trim();
  // Another scheme ("javascript:", "mailto:") is refused; "example.com:8080" is not one.
  if (/^[a-z][a-z\d+-]*:(?!\d)/i.test(v) && !/^https?:\/\//i.test(v)) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    return /^[^.\s]+(\.[^.\s]+)+$/.test(u.hostname) && !u.username ? u.toString() : null;
  } catch {
    return null;
  }
}

const onHost = (url: string, hosts: readonly string[]) => {
  const host = new URL(url).hostname.toLowerCase();
  return hosts.some((h) => host === h || host.endsWith(`.${h}`));
};

/** Only a Google Maps link over https, as visitors are sent straight to it. */
export function googleMapsUrl(raw: string): string | null {
  const url = webAddress(raw);
  if (!url?.startsWith('https://')) return null;
  const u = new URL(url);
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'maps.app.goo.gl') return url;
  if (host === 'goo.gl' || host === 'g.co') return u.pathname.startsWith('/maps') ? url : null;
  if (/^maps\.google\.(com|[a-z]{2}|com?\.[a-z]{2})$/.test(host)) return url;
  return /^google\.(com|[a-z]{2}|com?\.[a-z]{2})$/.test(host) && u.pathname.startsWith('/maps')
    ? url
    : null;
}

/** The services as they will be saved: trimmed, without blanks and repeats. */
export function cleanServices(values: string[]): string[] {
  const seen = new Set<string>();
  return values
    .map((v) => v.replace(/\s+/g, ' ').trim().slice(0, SERVICE_MAX_LENGTH))
    .filter((v) => {
      const key = v.toLowerCase();
      if (!v || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/** The longest review of the website the listing form takes. */
export const SITE_REVIEW_MAX = 500;

/** How the listing form asks for a review of the website: stars needed, or not. */
export type SiteReviewStep = 'required' | 'optional';

/**
 * Checks a whole form. With `complete` every required field must be filled in
 * (submitting, or saving a listing that is live or in review); without it only
 * the name is required, and what is filled in must still look right.
 *
 * `openCategories` are top-level categories without subcategories, which can
 * be chosen on their own. Images are checked by whoever knows about them.
 */
export function checkListingForm(
  fd: FormData,
  {
    complete,
    terms,
    siteReview = null,
    openCategories,
  }: {
    complete: boolean;
    terms: boolean;
    siteReview?: SiteReviewStep | null;
    openCategories: string[];
  },
): FieldErrors {
  const e: FieldErrors = {};
  const need = (key: string, message: string) => {
    if (complete && !value(fd, key)) e[key] = message;
  };
  const max = (key: string, n: number) => {
    if (value(fd, key).length > n) e[key] = `Use ${n} characters or fewer.`;
  };

  if (!value(fd, 'name')) e.name = 'Enter the business name.';
  max('name', 200);
  max('tagline', 200);
  need('category_parent', 'Choose a category.');
  if (value(fd, 'category_parent') && !openCategories.includes(value(fd, 'category_parent'))) {
    need('category_id', 'Choose a subcategory.');
  }

  const description = value(fd, 'description');
  need('description', 'Describe the business.');
  if (complete && description && description.length < DESCRIPTION_MIN) {
    e.description = `Write at least ${DESCRIPTION_MIN} characters (now ${description.length}).`;
  }
  if (description.length > DESCRIPTION_MAX) {
    e.description = `Use at most ${DESCRIPTION_MAX} characters (now ${description.length}).`;
  }

  need('country_id', 'Choose a country.');
  need('region_id', 'Choose a state.');
  need('city_id', 'Choose a city.');
  for (const [key, field, what] of [
    ['country_id', 'requested_country', 'country'],
    ['region_id', 'requested_region', 'state'],
    ['city_id', 'requested_city', 'city'],
  ]) {
    if (value(fd, key) === OTHER) need(field, `Type the name of the ${what}.`);
    max(field, 100);
  }
  need('address', 'Enter the street address.');
  max('address', 300);
  max('postal_code', 20);
  const maps = value(fd, 'google_maps_url');
  if (maps && !googleMapsUrl(maps)) {
    e.google_maps_url = 'Paste a Google Maps link that starts with https://.';
  }
  const lat = value(fd, 'latitude');
  const lng = value(fd, 'longitude');
  if (lat && !(Math.abs(Number(lat)) <= 90)) e.latitude = 'Latitude must be -90 to 90.';
  if (lng && !(Math.abs(Number(lng)) <= 180)) e.longitude = 'Longitude must be -180 to 180.';
  if (lat && !lng) e.longitude = 'Enter the longitude too, or leave both empty.';
  if (lng && !lat) e.latitude = 'Enter the latitude too, or leave both empty.';

  need('phone_primary', 'Enter a phone number.');
  for (const key of ['phone_primary', 'phone_secondary']) {
    const v = value(fd, key);
    if (v && (digits(v) < 6 || /[<>@]/.test(v))) e[key] = 'That phone number does not look right.';
    max(key, 40);
  }
  const whatsapp = value(fd, 'whatsapp');
  if (
    whatsapp &&
    (!/^(\+|00)[\d\s().-]+$/.test(whatsapp) || digits(whatsapp) < 8 || digits(whatsapp) > 17)
  ) {
    e.whatsapp = 'Start with the country code, for example +92 300 1234567.';
  }
  need('email', 'Enter an email address.');
  const email = value(fd, 'email');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    e.email = 'That email address does not look right.';
  }
  max('email', 200);
  need('website', 'Enter the website.');
  const website = value(fd, 'website');
  if (website && !webAddress(website)) {
    e.website = 'That website address does not look right. Example: example.com';
  }
  max('website', 300);

  let days = 0;
  for (let d = 0; d < 7; d++) {
    const mode = value(fd, `h${d}_mode`);
    if (mode) days++;
    if (mode !== 'hours') continue;
    const time = /^\d{2}:\d{2}/;
    if (!time.test(value(fd, `h${d}_open`)) || !time.test(value(fd, `h${d}_close`))) {
      e.hours = 'Give both an opening and a closing time for each open day.';
    }
  }
  if (complete && days === 0) e.hours = 'Fill in at least one day.';

  const services = cleanServices(fd.getAll('services').filter((v) => typeof v === 'string'));
  if (services.length > MAX_SERVICES) e.services = `Add at most ${MAX_SERVICES} services.`;

  for (const s of SOCIALS) {
    const raw = value(fd, `social_${s.key}`);
    const url = raw ? webAddress(raw) : null;
    if (raw && (!url || !onHost(url, s.hosts))) {
      e[`social_${s.key}`] =
        `Paste the address of ${/^[ix]/i.test(s.label) ? 'an' : 'a'} ${s.label} page (${s.hosts[0]}).`;
    }
    max(`social_${s.key}`, 300);
  }

  if (complete && siteReview) {
    if (!/^[1-5]$/.test(value(fd, 'site_rating'))) {
      if (siteReview === 'required') {
        e.site_rating = 'Choose a star rating to submit your business.';
      } else if (value(fd, 'site_review')) {
        e.site_rating = 'Choose a star rating for your review, or clear the text below.';
      }
    }
    if (value(fd, 'site_review').length > SITE_REVIEW_MAX) {
      e.site_review = `At most ${SITE_REVIEW_MAX} characters.`;
    }
  }
  if (complete && terms && fd.get('terms') !== 'on') {
    e.terms = 'Agree to the terms to submit your business.';
  }
  return e;
}
