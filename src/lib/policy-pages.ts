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
