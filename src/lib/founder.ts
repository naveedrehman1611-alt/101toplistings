import { uniqueLinks } from '@/lib/identity';
import { SITE_URL } from '@/lib/site-url';

/**
 * The founder as a schema.org Person. The About page publishes the full entity
 * and the Organization and blog posts point at it by @id, so search engines and
 * AI answers see one consistent person behind the brand.
 */

export const FOUNDER_ID = `${SITE_URL}/about#founder`;

export type FounderFields = {
  name: string;
  role: string;
  profile_url: string;
  /** The photo's URL, absolute or a /public path. */
  photo?: { src: string };
};

/** `profiles` are the founder's own pages elsewhere, added to the one on the About page. */
export function founderPersonSchema(
  f: FounderFields,
  profiles: string[] = [],
  /** The address of the About page now; the @id stays the same wherever it is. */
  path = '/about',
): Record<string, unknown> {
  const sameAs = uniqueLinks([f.profile_url.trim(), ...profiles]);
  return {
    '@type': 'Person',
    '@id': FOUNDER_ID,
    name: f.name,
    ...(f.role ? { jobTitle: f.role } : {}),
    url: `${SITE_URL}${path}`,
    ...(f.photo?.src
      ? { image: f.photo.src.startsWith('/') ? `${SITE_URL}${f.photo.src}` : f.photo.src }
      : {}),
    worksFor: { '@id': `${SITE_URL}/#organization` },
    ...(sameAs.length ? { sameAs } : {}),
  };
}
