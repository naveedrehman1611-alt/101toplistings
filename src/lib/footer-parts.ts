/*
 * What Admin → Footer edits: rows of the settings table, and sections of the
 * "site" page in site_content. Shared by the page, its form and its action.
 */

export const FOOTER_SETTING_GROUPS: { title: string; help?: string; keys: string[] }[] = [
  {
    title: 'Contact',
    help: 'Shown in the footer and sent to Google in the page code. A blank line is not shown.',
    keys: [
      'contact.email',
      'contact.phone',
      'contact.whatsapp',
      'contact.address',
      'contact.city',
      'contact.country',
    ],
  },
  {
    title: 'Social links',
    keys: [
      'social.facebook',
      'social.instagram',
      'social.linkedin',
      'social.x',
      'social.youtube',
      'site_reviews.trustpilot_url',
    ],
  },
  {
    title: 'About and copyright',
    keys: ['footer.about', 'footer.trust_line', 'footer.copyright'],
  },
];

export const FOOTER_SETTINGS = FOOTER_SETTING_GROUPS.flatMap((g) => g.keys);

export const FOOTER_COLUMNS = [
  'footer_quick_links',
  'footer_core_services',
  'footer_ai_services',
  'footer_extra',
] as const;

export const FOOTER_SECTIONS = [...FOOTER_COLUMNS, 'footer', 'profiles'] as const;
