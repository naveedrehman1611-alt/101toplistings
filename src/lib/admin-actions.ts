'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from './supabase-server';
import { tableTag } from './supabase';
import { requireRole, type Role } from './auth';
import { writeAudit } from './audit';
import { FormError, errorMessage } from './form-data';
import { checkLink } from './link-rules';
import { TRUSTPILOT_KEY } from './site-reviews';
import { settingLabel } from '@/components/admin/setting-field';

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Updates one settings row. Settings drive brand, contact and SEO defaults. */
export async function updateSetting(key: string, value: string): Promise<ActionResult> {
  const user = await requireRole('admin');
  const supabase = await createClient();

  const { data: before } = await supabase
    .from('settings')
    .select('key, value')
    .eq('key', key)
    .maybeSingle();

  if (!before) return { ok: false, error: `Unknown setting: ${key}` };

  let jsonValue: unknown;
  try {
    jsonValue = await settingValue(supabase, key, value.trim(), before.value);
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }

  const { data: after, error } = await supabase
    .from('settings')
    .update({ value: jsonValue, updated_by: user.id, updated_at: new Date().toISOString() })
    .eq('key', key)
    .select('key, value')
    .maybeSingle();

  if (error) return { ok: false, error: error.message };

  await writeAudit(user.id, 'update', 'setting', null, before, after);

  // Brand name and contact details render in the root layout, so every route
  // is stale after this.
  updateTag(tableTag('settings'));
  revalidatePath('/', 'layout');

  return { ok: true, message: `Saved ${key}.` };
}

/**
 * The value to store for a setting, checked against how the site uses it
 * (src/lib/chrome.ts): logo ids must name a media row, social links are
 * external https links, and header links are paths on this site, which is all
 * the header renders. Anything else is stored as before: numbers stay numbers so
 * thresholds keep comparing correctly, everything else is a JSON string.
 *
 * Not exported: every export of a 'use server' file is a public endpoint.
 */
async function settingValue(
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
    const link = checkLink(value, key);
    if (!link.url.startsWith('https://')) {
      throw new FormError(`${key} must be a full https:// address, or blank to hide the icon.`);
    }
    return link.url;
  }
  if (key === TRUSTPILOT_KEY) {
    if (value === '') return '';
    const { url } = checkLink(/^[a-z]+:/i.test(value) ? value : `https://${value}`, key);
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
        `${key} must be a phone number with its country code, such as +92 300 1234567.`,
      );
    }
    // wa.me opens only numbers with the country code, never ones starting with 0.
    if (key === 'contact.whatsapp' && /^0/.test(value)) {
      throw new FormError(`${key} needs the country code, such as +92, in place of the first 0.`);
    }
    return value;
  }
  if (key === 'contact.email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new FormError(`${key} must be an email address.`);
  }
  if (typeof before === 'boolean') {
    if (value !== 'true' && value !== 'false') throw new FormError(`${key} must be true or false.`);
    return value === 'true';
  }
  // Only a setting that holds a number is stored as one: a name such as "101" is text.
  return typeof before === 'number' && /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value;
}

/**
 * Saves every changed field in one go. Each change still goes through
 * updateSetting, which checks the role, validates the value for its key and
 * writes the audit entry; unchanged and structured values are skipped.
 */
export async function saveSettingsForm(
  back: '/admin/settings' | '/admin/footer',
  fd: FormData,
): Promise<void> {
  await requireRole('admin');
  const supabase = await createClient();
  const { data } = await supabase.from('settings').select('key, value');
  const current = new Map(
    ((data ?? []) as { key: string; value: unknown }[]).map((r) => [r.key, r.value]),
  );
  const saved: string[] = [];
  const errors: string[] = [];
  for (const [name, raw] of fd.entries()) {
    if (!name.startsWith('s:') || typeof raw !== 'string') continue;
    const key = name.slice(2);
    if (!current.has(key)) continue;
    const before = current.get(key);
    if (
      (typeof before === 'object' && before !== null) ||
      raw.trim() === (typeof before === 'string' ? before : JSON.stringify(before ?? '')).trim()
    )
      continue;
    const res = await updateSetting(key, raw);
    if (res.ok) saved.push(settingLabel(key));
    else errors.push(res.error);
  }
  const params = new URLSearchParams(
    errors.length
      ? { error: errors.join(' ') }
      : { ok: saved.length ? `Saved ${saved.join(', ')}.` : 'Nothing changed.' },
  );
  redirect(`${back === '/admin/footer' ? back : '/admin/settings'}?${params.toString()}`);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath('/', 'layout');
}

export type { Role };
