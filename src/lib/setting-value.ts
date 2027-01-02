import 'server-only';
import { settingLabel } from '@/components/admin/setting-field';
import { FormError } from './form-data';
import { checkLink } from './link-rules';
import { TRUSTPILOT_KEY } from './site-reviews';
import type { createClient } from './supabase-server';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The value to store for a setting, checked against how the site uses it
 * (src/lib/chrome.ts): logo ids must name a media row, social links are
 * external https links, and header links are paths on this site, which is all
 * the header renders. Anything else is stored as before: numbers stay numbers so
 * thresholds keep comparing correctly, everything else is a JSON string.
 */
export async function settingValue(
  supabase: Awaited<ReturnType<typeof createClient>>,
  key: string,
  value: string,
  before: unknown,
): Promise<unknown> {
  if (key.endsWith('_media_id')) {
    if (value === '') return '';
    if (!UUID.test(value)) throw new FormError('Choose an image from the list.');
    const { data, error } = await supabase.from('media').select('id').eq('id', value).maybeSingle();
    if (error) throw error;
    if (!data) throw new FormError('That image no longer exists. Choose another one.');
    return value;
  }
  if (key.startsWith('social.')) {
    if (value === '') return '';
    const link = checkLink(value, settingLabel(key));
    if (!link.url.startsWith('https://')) {
      throw new FormError(
        `${settingLabel(key)} must be a full https:// address, or blank to hide the icon.`,
      );
    }
    return link.url;
  }
  if (key === TRUSTPILOT_KEY) {
    if (value === '') return '';
    const { url } = checkLink(
      /^[a-z]+:/i.test(value) ? value : `https://${value}`,
      settingLabel(key),
    );
    const { protocol, hostname } = new URL(url, 'http://localhost');
    if (protocol !== 'https:' || !/(^|\.)trustpilot\.com$/.test(hostname)) {
      throw new FormError(
        'Paste the address of your Trustpilot page, such as https://www.trustpilot.com/review/example.com, or leave it blank.',
      );
    }
    return url;
  }
  if (key.startsWith('header.') && key.endsWith('_url')) {
    if (!value.startsWith('/') || value.startsWith('//')) {
      throw new FormError(`${key} must be a path on this site starting with /, such as /login.`);
    }
    return checkLink(value, key).url;
  }
  if (key === 'contact.phone' || key === 'contact.whatsapp') {
    const digits = value.replace(/\D/g, '').length;
    if (value && (!/^\+?[\d\s().-]+$/.test(value) || digits < 7 || digits > 15)) {
      throw new FormError(
        `${settingLabel(key)} must be a phone number with its country code, such as +92 300 1234567.`,
      );
    }
    // wa.me opens only numbers with the country code, never ones starting with 0.
    if (key === 'contact.whatsapp' && /^0/.test(value)) {
      throw new FormError(
        `${settingLabel(key)} needs the country code, such as +92, in place of the first 0.`,
      );
    }
    return value;
  }
  if (key === 'contact.country' && value.length === 2) return value.toUpperCase();
  if (key === 'contact.email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new FormError(`${settingLabel(key)} must be an email address.`);
  }
  if (typeof before === 'boolean') {
    if (value !== 'true' && value !== 'false') throw new FormError(`${key} must be true or false.`);
    return value === 'true';
  }
  // Only a setting that holds a number is stored as one: a name such as "101" is text.
  return typeof before === 'number' && /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value;
}
