import { definePage, defineSection, list, text, textarea, type PageSpec } from '../schema';

/*
 * The seven policy pages. They share one shape: a header and a list of clauses.
 * {email} is the address in Settings → Contact and {brand} the site's name.
 * lib/policies.ts holds their addresses, titles and search descriptions.
 */

const clause = {
  heading: text('Heading', '', { max: 120 }),
  body: textarea('Text', '', {
    max: 5000,
    hint: 'Leave a blank line between paragraphs. Use **bold**, *italic* and [link text](/path) for emphasis and links.',
    markdown: 'inline',
  }),
};

function policy(d: {
  label: string;
  path: string;
  title: string;
  intro: string;
  /** Privacy and terms stay up: people agree to them when they sign up. */
  required?: boolean;
  clauses: readonly { heading: string; body: string }[];
}) {
  return definePage({
    label: d.label,
    path: d.path,
    sections: {
      header: defineSection({
        label: 'Top of the page',
        description: d.required
          ? undefined
          : 'Hide this section to take the whole page off the site: its footer link and its place in the sitemap go too.',
        hideable: d.required ? false : undefined,
        fields: {
          eyebrow: text('Eyebrow', 'Legal & policies', { max: 60 }),
          title: text('Title', d.title, {
            max: 80,
            required: true,
            hint: 'The page H1 and breadcrumb.',
          }),
          updated: text('Last updated line', 'Last updated 30 December 2026', {
            max: 80,
            hint: 'Change the date whenever the text changes.',
          }),
          intro: textarea('Intro text', d.intro, { max: 800, markdown: 'inline' }),
        },
      }),
      policy: defineSection({
        label: 'Policy sections',
        description:
          'Each section of the page. Write {email} where our email address should stand: it comes from Settings → Contact.',
        hideable: false,
        fields: {
          clauses: list('Sections', { noun: 'section', max: 30, item: clause, default: d.clauses }),
        },
      }),
    },
  });
}

export const POLICY_PAGES = {
  terms: policy({
    label: 'Terms of use',
    path: '/terms',
    title: 'Terms of use',
    intro:
      'By using {brand} you agree to these terms. If you do not agree, please do not use the site.',
    required: true,
    clauses: [
      {
        heading: 'Using the directory',
        body: '{brand} lists local businesses to help people find and contact them. Business owners provide the details. We review each listing before it is published, but we do not verify every detail, so confirm prices, hours and availability with the business.\n\nWe are not a party to any agreement between you and a business listed here, and are not responsible for the goods or services they provide.',
      },
      {
        heading: 'Listing a business and writing reviews',
        body: 'List only a business you own or are authorised to represent. The full rules are in our [Listing and review policy](/listing-policy).',
      },
      {
        heading: 'Your content',
        body: 'You keep ownership of what you submit. By submitting it, you allow us to show it on the site and use it to promote the directory.',
      },
      {
        heading: 'Accounts',
        body: 'Keep your login details secure. We may suspend accounts used to spam, impersonate others or misuse the site.',
      },
      {
        heading: 'Paid services',
        body: 'Services you buy from us are covered by our [Service terms](/service-terms) and [Refund policy](/refund-policy).',
      },
      {
        heading: 'Changes',
        body: 'We may update these terms. The new version will be posted here with a new date at the top, and continuing to use the site means you accept it.',
      },
    ],
  }),
  privacy: policy({
    label: 'Privacy policy',
    path: '/privacy',
    title: 'Privacy policy',
    intro:
      'This policy explains what information {brand} collects when you browse the directory, create an account, list a business or contact us, and what we do with it.',
    required: true,
    clauses: [
      {
        heading: 'What we collect',
        body: 'Account details: your email address and password when you register. Our login provider handles passwords, and we never see them. If you continue with Google, we receive your name, email address and profile picture.\n\nBusiness listings: the details you submit, such as name, address, phone number, opening hours, photos and website. Approved listings are public.\n\nReviews, reports and claims: what you write, and the name you choose to show. The same goes for a review of our own website and for a client testimonial: we show the name, role, photo and text you agreed to.\n\nMessages: what you send by contact form, email, newsletter sign-up or WhatsApp.\n\nVisits: if you accept cookies, we see with Google Analytics which pages are visited, roughly from which country, on what kind of device, and whether a contact button is clicked.\n\nYour business’s social media links: we may use them to contact you about your listing. We show them on your listing only when your plan includes it.',
      },
      {
        heading: 'Why we use it',
        body: 'To run the directory and your account, to check listings and reviews before they go live, to answer you, to do the work you order, to stop spam, and to see which pages need improving.\n\nWe do not sell your personal information.',
      },
      {
        heading: 'Who helps us',
        body: 'These companies process data for us: Supabase (database, login and files, stored in Japan), Netlify (hosting), Resend (emails) and Google (Analytics and Google sign-in). Listing maps load from OpenStreetMap, which then sees your IP address. If you accept cookies, the review button loads from Trustpilot, which then sees the page address and basic browser details. WhatsApp chats are covered by WhatsApp’s own policy.\n\nBecause of this, your data may be processed outside your country.',
      },
      {
        heading: 'Cookies',
        body: 'We use cookies to keep you signed in and, only if you accept them, to count visits. We do not use advertising cookies. See our [Cookie policy](/cookie-policy).',
      },
      {
        heading: 'How long we keep it',
        body: 'Your account and listings stay until you ask us to remove them. We keep messages and order records as long as we need them to help you, or as the law requires.',
      },
      {
        heading: 'Your choices and rights',
        body: 'You can edit your listings from your dashboard. To see, correct, move or delete your data, or to object to how we use it, email {email}. We answer within one month.\n\nIf you are in the UK or the EU, you can also complain to your data protection authority.',
      },
      {
        heading: 'Children',
        body: '{brand} is for businesses and is not meant for anyone under 16.',
      },
      {
        heading: 'Changes',
        body: 'If this policy changes, the new version will be posted here with a new date at the top.',
      },
    ],
  }),
  cookie_policy: policy({
    label: 'Cookie policy',
    path: '/cookie-policy',
    title: 'Cookie policy',
    intro:
      'Cookies are small files a website saves in your browser. This page lists the ones {brand} uses.',
    clauses: [
      {
        heading: 'Cookies we need',
        body: 'Login cookies (their names contain “auth-token”) keep you signed in. Without them your account does not work. They are set only when you sign in.',
      },
      {
        heading: 'Cookies that count visits',
        body: 'Only if you press Accept in the cookie bar, Google Analytics sets _ga and a cookie that starts with _ga_. They tell visits apart so we can count them, and they can stay for up to two years.\n\nWith the same answer we load the Trustpilot review button from Trustpilot’s own servers. Without it you see a plain link to our Trustpilot page.',
      },
      {
        heading: 'Saved on your device',
        body: 'Your answer to the cookie bar is saved in your browser, so that we do not ask on every page. Some free tools also save your draft there, so that you do not lose it. We do not receive it.',
      },
      {
        heading: 'Advertising',
        body: 'We do not use advertising cookies today. If we start showing ads, we will update this page first.',
      },
      {
        heading: 'How to say no',
        body: 'Press Decline in the cookie bar. The site works the same, and Google Analytics is not loaded. To change your answer later, press “Cookie settings” at the bottom of any page.\n\nYou can also delete or block cookies in your browser settings. If you block the login cookies, you cannot sign in.',
      },
    ],
  }),
  service_terms: policy({
    label: 'Service terms',
    path: '/service-terms',
    title: 'Service terms',
    intro:
      'These terms apply when you buy a service from {brand}, such as SEO, content, link building or a website.',
    clauses: [
      {
        heading: 'Prices',
        body: 'Prices on this site are in US dollars and can change at any time. The price we send you in writing stays the same for 14 days, and does not change after you pay for that work.\n\nBank, card and transfer fees, and any tax you owe in your country, are not included.',
      },
      {
        heading: 'Payment',
        body: 'One-time jobs under $100 are paid in full before work starts. For larger jobs you pay 50% to start and 50% before the work goes live or is handed over. Monthly plans are paid at the start of each month.\n\nIf a payment is late, we pause the work until it arrives.',
      },
      {
        heading: 'What is included',
        body: 'Each package covers only what its description lists. Extra pages, extra rounds of changes and new features are quoted first, and we start them only after you agree.\n\nDomain, hosting, paid themes, plugins, tools and advertising budgets are paid by you, unless your package says they are included.',
      },
      {
        heading: 'Time',
        body: 'Delivery times are estimates. They start when we have your payment and everything we need from you: text, photos, logins and approvals. Waiting for these moves the date.\n\nYou confirm that you have the right to use the text, photos and logos you send us.',
      },
      {
        heading: 'Stopping a monthly plan',
        body: 'You can stop at any time. Message us before the next month begins and you will not be charged again. Refunds are explained in our [Refund policy](/refund-policy).',
      },
      {
        heading: 'Results',
        body: 'We promise to do the work described, carefully and honestly. We do not promise a position on Google, an amount of traffic, a number of links or a number of sales, because these depend on search engines, other websites and your market.\n\nWe do not buy or sell links to influence rankings.',
      },
      {
        heading: 'Ownership and access',
        body: 'After full payment, the website, text and designs we made for you are yours. Domains and hosting are registered in your name.\n\nPlease give us access by inviting us as a user where possible, and do not send passwords by chat. Remove our access when the work ends.',
      },
    ],
  }),
  refund_policy: policy({
    label: 'Refund policy',
    path: '/refund-policy',
    title: 'Refund policy',
    intro: 'This policy explains when you get money back for a {brand} service, and how to ask.',
    clauses: [
      {
        heading: 'Before we start',
        body: 'If we have not started the work, you get a full refund.',
      },
      {
        heading: 'After we start',
        body: 'For a one-time job, we refund the part of the work not yet done. We tell you what is finished and send you that work.\n\nIf we cannot do the work you paid for, we refund the part we did not deliver.',
      },
      {
        heading: 'Monthly plans',
        body: 'You can stop before the next month begins, and you will not be charged again. A month that has already started is not refunded.',
      },
      {
        heading: 'What we do not refund',
        body: 'Work you have approved or that is already live. Money paid to other companies, such as domain, hosting, themes, plugins and ads. A Google position that did not change, because we never promise one.',
      },
      {
        heading: 'How to ask',
        body: 'Email {email} with your name, the service and the date you paid. We reply within 3 working days. An agreed refund is sent the way you paid, within 10 working days.\n\nYour legal rights as a customer are not affected by this policy.',
      },
    ],
  }),
  listing_policy: policy({
    label: 'Listing and review policy',
    path: '/listing-policy',
    title: 'Listing and review policy',
    intro: 'These are the rules for adding a business to {brand} and for writing a review.',
    clauses: [
      {
        heading: 'Who can list',
        body: 'Only the owner of a business, or someone they have authorised. One listing for each real business or branch.',
      },
      {
        heading: 'What we do not accept',
        body: 'Fake or duplicate businesses, wrong addresses, names stuffed with keywords, copied text, illegal products or services, and adult content.',
      },
      {
        heading: 'How approval works',
        body: 'A person reviews each listing before it goes live, usually within 24 to 48 hours. If we cannot approve it, we tell you why, and you can fix it and send it again.',
      },
      {
        heading: 'Links',
        body: 'Every business can add its website. These links carry rel="nofollow", and we do not sell links without it.',
      },
      {
        heading: 'Featured and Verified',
        body: 'Featured is a paid place and is always labelled. Verified means we have confirmed the details. It cannot be bought.',
      },
      {
        heading: 'Reviews',
        body: 'A review must describe your own real experience. Do not review your own business or a competitor, and do not offer or accept anything in return for a review.\n\nWe do not remove a review because it is negative. We remove fake, abusive and off-topic ones.',
      },
      {
        heading: 'Report a problem',
        body: 'Use the report link on the listing, or email {email}. If your listing or review was removed and you disagree, reply to us and a person will look again.',
      },
    ],
  }),
  advertising_policy: policy({
    label: 'Advertising and content policy',
    path: '/advertising-policy',
    title: 'Advertising and content policy',
    intro:
      'This policy explains how ads, paid placements and articles from other people work on {brand}.',
    clauses: [
      {
        heading: 'Paid content is labelled',
        body: 'Every ad, featured listing and paid article is clearly marked, for example “Featured” or “Sponsored”.',
      },
      {
        heading: 'Links in paid content',
        body: 'Links that are part of a paid placement carry rel="sponsored". We do not sell links that are meant to change search rankings, and we do not trade links.',
      },
      {
        heading: 'Articles from other people',
        body: 'We publish an outside article only when it is original, useful to business owners and has a named author. We may edit it or say no. Payment never decides whether an article is presented as our own advice.',
      },
      {
        heading: 'What we do not advertise',
        body: 'Gambling, adult services, illegal products, unapproved medicines, loan scams and anything misleading.',
      },
      {
        heading: 'Talk to us',
        body: 'To advertise or suggest an article, email {email} or message us on WhatsApp. We answer with the price and rules in writing.',
      },
    ],
  }),
} satisfies Record<string, PageSpec>;
