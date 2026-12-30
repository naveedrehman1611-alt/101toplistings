import { cache } from 'react';
import { getPageContent } from './content/get';
import { paragraphs } from './content/schema';
import { getSettings, settingText } from './queries';
import type { SeoRoute } from './seo';

/** The policy pages, in footer order. Their text lives in content/pages/policies.ts. */
export const POLICIES = [
  {
    id: 'privacy',
    path: '/privacy',
    title: 'Privacy policy',
    description: 'What we collect, why we collect it, and how to have it corrected or removed.',
  },
  {
    id: 'terms',
    path: '/terms',
    title: 'Terms of use',
    description: 'The rules for using the directory, listing a business and posting reviews.',
  },
  {
    id: 'cookie_policy',
    path: '/cookie-policy',
    title: 'Cookie policy',
    description: 'The cookies this website uses, what each one is for, and how to say no to them.',
  },
  {
    id: 'service_terms',
    path: '/service-terms',
    title: 'Service terms for SEO and websites',
    description:
      'How prices, payment, delivery and ownership work when you buy SEO, content, link building or a website from us.',
  },
  {
    id: 'refund_policy',
    path: '/refund-policy',
    title: 'Refund policy for our services',
    description:
      'When you get your money back for a paid service, what we cannot refund, and how to ask for a refund.',
  },
  {
    id: 'listing_policy',
    path: '/listing-policy',
    title: 'Listing and review policy',
    description:
      'Who can add a business, what we do not accept, how approval works, and the rules for writing a review.',
  },
  {
    id: 'advertising_policy',
    path: '/advertising-policy',
    title: 'Advertising and content policy',
    description:
      'How ads, featured listings, paid articles and outside content are labelled and checked on this website.',
  },
] as const satisfies readonly {
  id: string;
  path: SeoRoute;
  title: string;
  description: string;
}[];

export type PolicyId = (typeof POLICIES)[number]['id'];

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

/** The policies on show, for the footer and the sitemap. */
export async function visiblePolicies(): Promise<
  { id: PolicyId; path: SeoRoute; label: string }[]
> {
  const all = await Promise.all(
    POLICIES.map(async ({ id, path }) => {
      const p = await getPolicy(id);
      return p ? { id, path, label: p.title } : null;
    }),
  );
  return all.filter((p) => p !== null);
}
