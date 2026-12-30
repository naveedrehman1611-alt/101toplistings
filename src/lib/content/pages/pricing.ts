/**
 * Prices for the services sold as packages, and the only place they are
 * written: the service page, /pricing and the order page all read these
 * sections (see lib/service-pricing.ts). Each section is keyed by the service's
 * slug. Edited in Admin → Content → Service prices.
 */

import {
  definePage,
  defineSection,
  icon,
  list,
  text,
  textarea,
  toggle,
  type ItemDefault,
  type PageSpec,
} from '../schema';

const cardItem = {
  icon: icon('Icon', 'check_circle'),
  name: text('Name', '', { max: 60, required: true }),
  price: text('Price', '', { max: 30, required: true, hint: 'With the currency, such as $35.' }),
  per: text('Per', 'one time', {
    max: 40,
    hint: 'Shown next to the price: "one time", "per month" or "and up, one time".',
  }),
  body: text('One line about it', '', { max: 160 }),
  facts: textarea('Facts', '', {
    max: 800,
    hint: 'One per line, written as Label: value. Example: Ready in: 4 days',
  }),
  points: textarea('What is included', '', { max: 2000, hint: 'One point per line.' }),
  button: text('Button text', 'Order now', { max: 40 }),
  recommended: toggle(
    'Recommended (navy card)',
    false,
    'Only one card is shown as recommended: the first one ticked.',
  ),
  slug: text('Order page address', '', {
    max: 80,
    slugOf: 'name',
    hint: 'The last part of the order page link. Leave blank on a new card and it is made from the name. Keep it as it is when you rename a card, so old links go on working.',
  }),
};

type Card = ItemDefault<typeof cardItem>;

/** One service's prices. Hiding the section hides its cards and its “See prices” button. */
function pricing(
  label: string,
  d: {
    heading: string;
    intro: string;
    from: string;
    cards: readonly Card[];
    extrasHeading?: string;
    extras?: string;
    terms: string;
    footnote: string;
    promises: readonly { value: string; label: string }[];
  },
) {
  return defineSection({
    label,
    description:
      'The price cards on this service’s page. The same prices show on the Pricing page and the order pages.',
    fields: {
      heading: text('Heading', d.heading, { max: 100 }),
      intro: textarea('Short text', d.intro, { max: 300 }),
      from: text('Price in the top button (from)', d.from, {
        max: 30,
        hint: 'The button reads “See prices from …”. The Pricing page shows it too.',
      }),
      cards: list('Cards', { noun: 'card', max: 6, item: cardItem, default: d.cards }),
      extras_heading: text('Extras heading', d.extrasHeading ?? 'Add to any package', { max: 80 }),
      extras: textarea('Extras', d.extras ?? '', {
        max: 2000,
        hint: 'One per line, written as Name | price. Leave blank for none.',
      }),
      terms: textarea('Before you order', d.terms, { max: 4000, hint: 'One point per line.' }),
      footnote: textarea('Small note', d.footnote, { max: 500 }),
      promises: list('Promise tiles at the top of the page', {
        noun: 'tile',
        max: 3,
        hint: 'Only promise what you can keep.',
        item: {
          value: text('Big text', '', { max: 14 }),
          label: text('Label', '', { max: 40 }),
        },
        default: d.promises,
      }),
    },
  });
}

export const SERVICE_PRICING_PAGE = definePage({
  label: 'Service prices',
  path: '/pricing',
  sections: {
    'content-marketing': pricing('Content marketing', {
      heading: 'Content that starts at $35',
      intro: 'Order one article to see how we write. Go monthly only if you like it.',
      from: '$35',
      cards: [
        {
          icon: 'fact_check',
          name: 'One Article',
          price: '$35',
          per: 'one time',
          body: 'Try us with a single article first.',
          facts: 'Articles: 1\nLength: About 1,000 words\nReady in: 4 days',
          points:
            'One topic your customers search for\nTitle and meta description\nLinks to your own services\nEdited and fact-checked by a person\n1 round of changes',
          button: 'Order One Article',
          recommended: false,
          slug: 'one-article',
        },
        {
          icon: 'campaign',
          name: 'Monthly Content',
          price: '$119',
          per: 'per month',
          body: 'A steady article every week.',
          facts: 'Articles: 4 a month\nLength: About 1,000 words\nContract: None, stop any month',
          points:
            'Everything in One Article\nTopic plan for the month\nPublished on your website for you\nA picture for every article\nShort monthly report',
          button: 'Start Monthly Content',
          recommended: true,
          slug: 'monthly-content',
        },
        {
          icon: 'rocket_launch',
          name: 'Content Growth',
          price: '$249',
          per: 'per month',
          body: 'New articles, and your old pages improved.',
          facts:
            'Articles: 8 a month\nOld pages improved: 2 a month\nContract: None, stop any month',
          points:
            'Everything in Monthly Content\nCompetitor topic check\nShared content calendar\nOutdated pages updated or merged\nMonthly call to plan the next topics',
          button: 'Grow My Content',
          recommended: false,
          slug: 'content-growth',
        },
      ],
      terms:
        'Prices can change. The price we send you in writing stays the same for 14 days, and never changes after you pay.\nOne Article is paid before we write. Monthly plans are paid at the start of each month, and you can stop before the next one.\nAfter you pay, the article is yours to use anywhere.\nWork outside your plan is quoted first. Nothing is added without your yes.\nWe promise the work, not a Google position. Rankings depend on Google and your competitors.',
      footnote:
        'You approve every topic before we write. No one can promise a Google ranking, so we don’t.',
      promises: [
        { value: '4 days', label: 'First article ready' },
        { value: 'Free', label: 'Round of changes' },
        { value: 'None', label: 'Contract' },
      ],
    }),
    'digital-marketing': pricing('Digital marketing', {
      heading: 'One monthly plan, no contract',
      intro: 'SEO, content and local search done for you. Pick a size and change it any month.',
      from: '$99 a month',
      cards: [
        {
          icon: 'location_on',
          name: 'Starter',
          price: '$99',
          per: 'per month',
          body: 'Get the basics right, one step a month.',
          facts:
            'Pages improved: 2 a month\nNew articles: 1 a month\nContract: None, stop any month',
          points:
            'SEO check of your website first\nGoogle Business Profile kept up to date\nTitles, headings and text improved\nPlain-language monthly report',
          button: 'Start With Starter',
          recommended: false,
          slug: 'starter',
        },
        {
          icon: 'monitoring',
          name: 'Growth',
          price: '$199',
          per: 'per month',
          body: 'SEO, content and local search together.',
          facts:
            'Pages improved: 5 a month\nNew articles: 3 a month\nContract: None, stop any month',
          points:
            'Everything in Starter\n10 local listings added every month\nTechnical problems found and fixed\nA simple way to ask for reviews\nCalls and form enquiries tracked',
          button: 'Grow My Business',
          recommended: true,
          slug: 'growth',
        },
        {
          icon: 'rocket_launch',
          name: 'Full Plan',
          price: '$349',
          per: 'per month',
          body: 'For a business in a competitive market.',
          facts:
            'Pages improved: 8 a month\nNew articles: 5 a month\nContract: None, stop any month',
          points:
            'Everything in Growth\n25 personal outreach emails a month\nCompetitor check every month\nContact pages and forms improved\nMonthly call to go through results',
          button: 'Get the Full Plan',
          recommended: false,
          slug: 'full-plan',
        },
      ],
      terms:
        'Prices can change. The price we send you in writing stays the same for 14 days, and never changes after you pay.\nYou pay at the start of each month. To stop, message us before the next month begins.\nWork outside your plan is quoted first. Nothing is added without your yes.\nAd budgets, paid tools and other companies’ fees are not included.\nWe promise the work, not a Google position. Rankings depend on Google and your competitors.',
      footnote:
        'SEO usually takes a few months to show results. No one can promise a Google ranking, so we don’t.',
      promises: [
        { value: 'Free', label: 'SEO audit first' },
        { value: 'Monthly', label: 'Plain report' },
        { value: 'None', label: 'Contract' },
      ],
    }),
    'link-building': pricing('Link building', {
      heading: 'Honest link building, priced by the work',
      intro: 'You pay for listings, repairs and outreach we really do, never for bought links.',
      from: '$49',
      cards: [
        {
          icon: 'storefront',
          name: 'Local Listings',
          price: '$49',
          per: 'one time',
          body: 'Your business on directories people use.',
          facts: 'Business listings: 25, added by hand\nOutreach emails: No\nReady in: 10 days',
          points:
            'Known directories only, no link farms\nSame name, address and phone everywhere\nOld and duplicate listings checked\nA sheet with every link\nAll logins handed over to you',
          button: 'Get Listed',
          recommended: false,
          slug: 'local-listings',
        },
        {
          icon: 'link',
          name: 'Listings + Link Repair',
          price: '$99',
          per: 'one time',
          body: 'Win back links you have already earned.',
          facts: 'Business listings: 35, added by hand\nOutreach emails: 15\nReady in: 3 weeks',
          points:
            'Everything in Local Listings\nFull check of the links you have now\nLinks to dead pages sent to live ones\nSites that mention you asked for a link\nList of sites that link to competitors',
          button: 'Repair My Links',
          recommended: true,
          slug: 'listings-link-repair',
        },
        {
          icon: 'mail',
          name: 'Monthly Outreach',
          price: '$199',
          per: 'per month',
          body: 'We ask sites in your field to link to you.',
          facts:
            'Outreach emails: 50 a month\nArticle worth linking to: 1 a month\nContract: None, stop any month',
          points:
            'Relevant sites chosen by hand\nEvery email written personally\nPolite follow-ups included\nReport of every site and its reply\nNo paid links, ever',
          button: 'Start Outreach',
          recommended: false,
          slug: 'monthly-outreach',
        },
      ],
      terms:
        'Prices can change. The price we send you in writing stays the same for 14 days, and never changes after you pay.\nYou pay for research, listings and outreach work. We never pay a website for a link, and we never sell links.\nWe can’t promise how many sites will link to you, or that a link will stay forever.\nPackages under $100 are paid before work starts. Monthly Outreach is paid at the start of each month, and you can stop before the next one.\nWe promise the work, not a Google position. Rankings depend on Google and your competitors.',
      footnote:
        'Each website decides whether to link to you, so we can’t promise a number of links. You see every email and every reply.',
      promises: [
        { value: '10 days', label: 'For 25 listings' },
        { value: '100%', label: 'Of our work shown' },
        { value: 'Zero', label: 'Paid links' },
      ],
    }),
    'wordpress-development': pricing('WordPress development', {
      heading: 'WordPress, from a quick fix to a full store',
      intro: 'Fixed prices, agreed in writing before we start.',
      from: '$39',
      cards: [
        {
          icon: 'build',
          name: 'WordPress Fix',
          price: '$39',
          per: 'one time',
          body: 'One problem on your site, solved.',
          facts: 'For: A site you already have\nBackup first: Yes\nReady in: 2 days',
          points:
            'An error, slow page, form or layout problem\nWe check it and confirm before you pay\nTested on phone and computer\nShort note on what was wrong',
          button: 'Fix My WordPress Site',
          recommended: false,
          slug: 'wordpress-fix',
        },
        {
          icon: 'grid_view',
          name: 'WordPress Website',
          price: '$299',
          per: 'one time',
          body: 'A new site you can edit yourself.',
          facts: 'Pages: Up to 6\nDomain + hosting: You pay\nReady in: About 2 weeks',
          points:
            'Light, fast theme in your brand colours\nChange text, photos and pages yourself\nContact form and WhatsApp button\nSEO, sitemap and schema set up\nBackups and security set up\nTraining video and 2 rounds of changes',
          button: 'Build My Website',
          recommended: true,
          slug: 'wordpress-website',
        },
        {
          icon: 'shopping_bag',
          name: 'WordPress Store',
          price: '$599',
          per: 'one time',
          body: 'Sell online with WooCommerce.',
          facts: 'Products added: Up to 30\nDomain + hosting: You pay\nReady in: About 4 weeks',
          points:
            'Everything in WordPress Website\nCart, checkout and payments\nDelivery options and order emails\nProduct schema for Google\nTraining video on adding products\n3 rounds of changes',
          button: 'Build My Store',
          recommended: false,
          slug: 'wordpress-store',
        },
      ],
      extrasHeading: 'Add to any website',
      extras:
        'Extra page | $25\nText written for you | $15 per page\nSpeed improvement | $59\nMove to a new host | $49\nSecond language | $79\nWebsite care | $19 per month',
      terms:
        'Prices can change. The price we send you in writing stays the same for 14 days, and never changes after you pay.\nJobs under $100 are paid in full before work starts. Larger jobs: 50% to start, 50% before the site goes live.\nThe time starts when we have your payment, text, photos and logins.\nDomain, hosting, paid themes and plugins are separate, unless the card says they are included.\nAfter full payment the website is yours. More changes than your package includes are quoted first.',
      footnote:
        'We set up your domain and hosting for you, always in your own name. Paid themes or plugins are only added if you agree.',
      promises: [
        { value: '2 days', label: 'For a small fix' },
        { value: '2 weeks', label: 'For a new site' },
        { value: 'Yours', label: 'Site and domain' },
      ],
    }),
    'web-development': pricing('Web development', {
      heading: 'Choose the website that fits your business',
      intro:
        'Start simple, run it yourself, or build something powerful. The site and the domain belong to you.',
      from: '$149',
      cards: [
        {
          icon: 'smartphone',
          name: 'Static Website',
          price: '$149',
          per: 'one time',
          body: 'For a small business that needs to be online.',
          facts:
            'Pages: Up to 4\nAdmin panel: No\nWho updates it: We do\nDomain + hosting: You pay\nReady in: About 1 week',
          points:
            'Home, About, Services and Contact\nFast, and looks right on phones\nContact form and WhatsApp button\nTitle, description and sitemap\n1 round of changes',
          button: 'Get a Static Website',
          recommended: false,
          slug: 'static-website',
        },
        {
          icon: 'language',
          name: 'Admin Panel Website',
          price: '$349',
          per: 'one time',
          body: 'For a business that updates its own site.',
          facts:
            'Pages: Up to 10\nAdmin panel: Yes\nWho updates it: You do, any time\nDomain + hosting: You pay\nReady in: About 3 weeks',
          points:
            'Everything in Static Website\nChange text, photos and pages yourself\nBlog or news section\nOn-page SEO and business schema\nAnalytics and Search Console setup\n2 rounds of changes',
          button: 'Get an Admin Panel',
          recommended: true,
          slug: 'admin-panel-website',
        },
        {
          icon: 'rocket_launch',
          name: 'Powerful Website',
          price: '$799',
          per: 'and up, one time',
          body: 'For selling, bookings or customer accounts.',
          facts:
            'Pages: 10 or more\nAdmin panel: Advanced\nWho updates it: You and your team\nDomain + hosting: Year 1 included\nReady in: 5 to 8 weeks',
          points:
            'Everything in Admin Panel Website\nOne main system: online store, booking, directory or customer login\nOnline payments\nAutomatic emails for orders or bookings\nTraining video for your team\n3 rounds of changes',
          button: 'Plan a Powerful Website',
          recommended: false,
          slug: 'powerful-website',
        },
      ],
      extrasHeading: 'Add to any website',
      extras:
        'Extra page | $25\nText written for you | $15 per page\nLogo design | $39\nSecond language | $79\nGoogle Business Profile | $49\nWebsite care | $19 per month',
      terms:
        'Prices can change. The price we send you in writing stays the same for 14 days, and never changes after you pay.\nJobs under $100 are paid in full before work starts. Larger jobs: 50% to start, 50% before the site goes live.\nThe time starts when we have your payment, text, photos and logins.\nDomain, hosting, paid themes and plugins are separate, unless the card says they are included.\nAfter full payment the website is yours. More changes than your package includes are quoted first.',
      footnote:
        'We set up your domain and hosting for you, always in your own name. With Powerful Website we pay the first year, up to $100. After that you pay the provider directly.',
      promises: [
        { value: '1 week', label: 'For a static site' },
        { value: 'Free', label: 'Round of changes' },
        { value: 'Yours', label: 'Site and domain' },
      ],
    }),
  },
} satisfies PageSpec);

/** A service with a section above. */
export type PricedService = keyof (typeof SERVICE_PRICING_PAGE)['sections'];
