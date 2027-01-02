import { cache } from 'react';
import { getPageContent } from './content/get';
import { paragraphs } from './content/schema';
import { moved } from './moves';
import { getSettings, settingText } from './queries';
import { POLICIES, type PolicyId } from './policy-pages';
import type { SeoRoute } from './seo';
import { getMoves } from './site-settings';

export { POLICIES, type PolicyId };

export type Policy = {
  path: SeoRoute;
  eyebrow: string;
  title: string;
  updated: string;
  intro: string;
  sections: { heading: string; body: string[] }[];
};

/** One policy, ready to draw; null when it is hidden in the admin. */
export const getPolicy = cache(async function getPolicy(id: PolicyId): Promise<Policy | null> {
  const [{ header, policy }, settings] = await Promise.all([getPageContent(id), getSettings()]);
  if (!header.visible) return null;
  const email = settingText(settings, 'contact.email').trim();
  const reach = email ? `[${email}](mailto:${email})` : '[our contact page](/contact)';
  return {
    path: POLICIES.find((p) => p.id === id)!.path,
    eyebrow: header.eyebrow,
    title: header.title,
    updated: header.updated,
    intro: header.intro,
    sections: policy.clauses.map((c) => ({
      heading: c.heading,
      body: paragraphs(c.body.replaceAll('{email}', reach)),
    })),
  };
});

/** The policies on show, where they are now, for the footer and the sitemap. */
export async function visiblePolicies(): Promise<
  { id: PolicyId; route: SeoRoute; path: string; label: string }[]
> {
  const moves = await getMoves();
  const all = await Promise.all(
    POLICIES.map(async ({ id, path: route }) => {
      const p = moves.removed.has(route) ? null : await getPolicy(id);
      return p
        ? { id, route, path: moved(route, moves), label: moves.names.get(route) ?? p.title }
        : null;
    }),
  );
  return all.filter((p) => p !== null);
}
