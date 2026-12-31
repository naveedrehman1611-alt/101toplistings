import { MIN_CITY_LISTINGS_TO_INDEX } from '@/lib/seo';
import { FormField, inputCls, selectCls, textareaCls } from './kit';

export type SettingRow = { key: string; value: unknown };

/** Plain-language labels, so nobody has to read footer.newsletter_text. */
const LABEL: Record<string, string> = {
  'brand.name': 'Brand name',
  'brand.name_accent': 'Accent part of the name',
  'brand.logo_light_media_id': 'Logo on light backgrounds',
  'brand.logo_dark_media_id': 'Logo on dark backgrounds',
  'brand.tagline': 'Tagline',
  'brand.domain': 'Domain',
  'header.login_label': 'Sign-in link text',
  'header.login_url': 'Sign-in link',
  'header.register_label': 'Sign-up link text',
  'header.register_url': 'Sign-up link',
  'header.cta_label': 'Header button label',
  'header.cta_url': 'Header button link',
  'footer.tagline': 'Line under the footer logo',
  'footer.about': 'About text',
  'footer.locations_heading': 'Locations column heading',
  'footer.links_heading': 'Links column heading',
  'footer.newsletter_heading': 'Newsletter heading',
  'footer.newsletter_text': 'Newsletter text',
  'footer.newsletter_placeholder': 'Newsletter email placeholder',
  'footer.newsletter_button': 'Newsletter button label',
  'footer.trust_line': 'Trust line',
  'footer.copyright': 'Copyright line',
  'contact.email': 'Support email',
  'contact.phone': 'Phone number',
  'contact.whatsapp': 'WhatsApp number',
  'contact.address': 'Office address',
  'contact.city': 'City (for Google)',
  'contact.country': 'Country (for Google)',
  'site_reviews.trustpilot_url': 'Trustpilot page',
  'social.facebook': 'Facebook',
  'social.instagram': 'Instagram',
  'social.x': 'X (Twitter)',
  'social.linkedin': 'LinkedIn',
  'social.youtube': 'YouTube',
  'seo.default_title': 'Default page title',
  'seo.default_description': 'Default meta description',
  'seo.location_page_min_listings': 'Listings a city page needs to be indexed',
};

export function settingLabel(key: string): string {
  return LABEL[key] ?? key;
}

/** Longer values get a textarea. */
const LONG = new Set([
  'footer.about',
  'footer.tagline',
  'contact.address',
  'seo.default_description',
  'footer.trust_line',
]);

const SOCIAL_HELP = 'An empty value hides the icon in the footer.';

const HELP: Record<string, string> = {
  'brand.name':
    'Shown in the header, the footer and every page title. Homepage and footer copy say {brand} where the name goes, so a rebrand is this one edit.',
  'brand.name_accent':
    'The end of the brand name drawn in orange in the logo wordmark, such as Site in RankYouSite. It must be how the name ends; leave it blank for one colour.',
  'brand.logo_light_media_id':
    'Logo shown on white backgrounds (inner-page header). Upload it in Media first. Until one is chosen, the brand name is drawn as a wordmark.',
  'brand.logo_dark_media_id':
    'Logo shown on dark backgrounds (homepage header, footer). Falls back to the light logo.',
  'brand.tagline':
    'Not shown by the current design: the line under the footer logo is footer.tagline.',
  'brand.domain': 'Display only — the canonical URL comes from NEXT_PUBLIC_SITE_URL.',
  'header.login_label': 'Text of the sign-in link in the header.',
  'header.login_url': 'Where the sign-in link goes: a path on this site, such as /login.',
  'header.register_label': 'Text of the sign-up link in the header.',
  'header.register_url': 'Where the sign-up link goes: a path on this site, such as /register.',
  'header.cta_label': 'Text of the button at the end of the header.',
  'header.cta_url':
    'Where the header button goes: a path on this site, such as /dashboard/listings/new.',
  'footer.tagline': 'The line under the logo in the footer. {brand} becomes the brand name.',
  'footer.locations_heading':
    'Heading of the footer column of city links. Edit the links in Menus → Locations.',
  'footer.links_heading':
    'Heading of the footer column of page links. Edit the links in Menus → Useful Links.',
  'footer.newsletter_heading': 'Heading of the newsletter sign-up in the footer.',
  'footer.newsletter_text':
    'The line above the newsletter email box. {brand} becomes the brand name.',
  'footer.newsletter_placeholder': 'Placeholder text inside the newsletter email box.',
  'footer.newsletter_button': 'Label of the newsletter subscribe button.',
  'footer.about': 'The paragraph under the footer logo.',
  'footer.trust_line':
    'Text after the five stars in the pill under the footer blurb, such as "5.0 Google Rating · 500+ Clients Ranked". Leave it blank to hide the pill.',
  'footer.copyright': 'Follows the year in the footer bottom bar. {brand} becomes the brand name.',
  'contact.email': 'Rendered in the footer and on the contact page.',
  'contact.phone':
    'Shown complete in the footer, with a link that calls it. Leave it blank to hide the line.',
  'contact.whatsapp':
    'Every WhatsApp link and the green chat button open a chat with this number. Start with the country code, such as +92.',
  'contact.address':
    'A street address, shown in the footer. Leave it blank without an office: the footer then shows the line under Logo and small texts.',
  'contact.city':
    'Where the business is based, such as Lahore. Google reads it in the page code; visitors do not see it.',
  'contact.country': 'The country as two letters, such as PK, or its name.',
  'social.facebook': `Full https:// address of the Facebook page. ${SOCIAL_HELP}`,
  'social.instagram': `Full https:// address of the Instagram profile. ${SOCIAL_HELP}`,
  'social.x': `Full https:// address of the X (Twitter) profile. ${SOCIAL_HELP}`,
  'social.linkedin': `Full https:// address. Your own profile (/in/) or the page of the business (/company/). ${SOCIAL_HELP}`,
  'social.youtube': `Full https:// address of the YouTube channel. ${SOCIAL_HELP}`,
  'site_reviews.trustpilot_url':
    'Opens from the “Review us on Trustpilot” button. Leave it blank to remove the button everywhere.',
  'seo.default_title': 'Fallback title, and the homepage title.',
  'seo.default_description': 'Fallback meta description.',
  'seo.location_page_min_listings':
    'A city page below this many live listings is served noindex, so thin pages stay out of search, and the homepage does not link to it. Fixed in the code.',
};

const asText = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));
const isBlob = (v: unknown) => typeof v === 'object' && v !== null;

/** One row of the settings table as a form field; saveSettingsForm reads it back. */
export function SettingField({
  row,
  media = [],
}: {
  row: SettingRow;
  /** Choices for the logo settings. */
  media?: { id: string; label: string }[];
}) {
  const id = `set-${row.key.replace(/\W/g, '-')}`;
  const name = `s:${row.key}`;
  const label = LABEL[row.key] ?? row.key;
  const help = HELP[row.key];
  // The site uses the number in the code, so that is the one to show.
  if (row.key === 'seo.location_page_min_listings') {
    return (
      <FormField label={label} htmlFor={id} help={help}>
        <input
          id={id}
          readOnly
          value={MIN_CITY_LISTINGS_TO_INDEX}
          className={`${inputCls} bg-[#F8FAFC] text-[#64748B]`}
        />
      </FormField>
    );
  }
  if (isBlob(row.value)) {
    return (
      <FormField
        label={label}
        htmlFor={id}
        full
        help="A structured value: it needs a dedicated form, which is not built yet, so it is shown read-only."
      >
        <input
          id={id}
          readOnly
          value={asText(row.value)}
          className={`${inputCls} bg-[#F8FAFC] text-[#64748B]`}
        />
      </FormField>
    );
  }
  if (row.key.endsWith('_media_id')) {
    const value = typeof row.value === 'string' ? row.value : '';
    const listed = media.some((o) => o.id === value);
    return (
      <FormField
        label={label}
        htmlFor={id}
        full
        help={<>{help} Upload images under Media first.</>}
      >
        <select id={id} name={name} defaultValue={value} className={selectCls}>
          <option value="">No image</option>
          {value && !listed ? (
            <option value={value}>Saved image (not in the library list)</option>
          ) : null}
          {media.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </FormField>
    );
  }
  const text = asText(row.value ?? '');
  return (
    <FormField
      label={label}
      htmlFor={id}
      full={LONG.has(row.key) || row.key.startsWith('social.')}
      help={help}
    >
      {LONG.has(row.key) ? (
        <textarea id={id} name={name} rows={3} defaultValue={text} className={textareaCls} />
      ) : (
        <input
          id={id}
          name={name}
          type={typeof row.value === 'number' ? 'number' : 'text'}
          defaultValue={text}
          className={inputCls}
        />
      )}
    </FormField>
  );
}
