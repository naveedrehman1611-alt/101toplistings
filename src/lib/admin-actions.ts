'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from './supabase-server';
import { tableTag } from './supabase';
import { requireRole, type Role } from './auth';
import { writeAudit } from './audit';
import { errorMessage } from './form-data';
import { settingValue } from './setting-value';
import { settingLabel } from '@/components/admin/setting-field';

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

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
 * Saves every changed field in one go. Each change still goes through
 * updateSetting, which checks the role, validates the value for its key and
 * writes the audit entry; unchanged and structured values are skipped.
 */
export async function saveSettingsForm(fd: FormData): Promise<void> {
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
  redirect(`/admin/settings?${params.toString()}`);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath('/', 'layout');
}

export type { Role };
