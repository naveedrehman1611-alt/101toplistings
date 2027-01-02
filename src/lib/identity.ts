/**
 * Where else on the web we are, for the sameAs of the structured data. The links
 * come from the social settings, Trustpilot and Admin → Footer → Our other
 * profiles. A page about a person describes the founder, not the business.
 */

const SOCIAL = ['facebook', 'instagram', 'linkedin', 'x', 'youtube'].map((n) => `social.${n}`);
const TRUSTPILOT = 'site_reviews.trustpilot_url';

const PERSON = /^https?:\/\/(?:[\w-]+\.)?(?:linkedin\.com\/in|crunchbase\.com\/person)\//i;

/** Links that open, each once however it is written: www. and a last "/" do not matter. */
export function uniqueLinks(links: string[]): string[] {
  const seen = new Set<string>();
  return links.filter((link) => {
    if (!/^https?:\/\/\S+$/.test(link)) return false;
    const key = link
      .replace(/^https?:\/\/(www\.)?/i, '')
      .replace(/#.*$/, '')
      .replace(/\/+$/, '')
      .toLowerCase();
    return seen.has(key) ? false : !!seen.add(key);
  });
}

export function identityLinks(
  settings: Record<string, unknown>,
  profiles: { visible: boolean; items: { url: string }[] },
): { company: string[]; person: string[] } {
  const all = uniqueLinks(
    [
      ...[...SOCIAL, TRUSTPILOT].map((key) => settings[key]),
      ...(profiles.visible ? profiles.items.map((p) => p.url) : []),
    ].map((v) => (typeof v === 'string' ? v.trim() : '')),
  );
  return {
    company: all.filter((link) => !PERSON.test(link)),
    person: all.filter((link) => PERSON.test(link)),
  };
}
