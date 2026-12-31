'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { settingLabel } from '@/components/admin/setting-field';
import { writeAudit } from './audit';
import { requireRole, roleAtLeast } from './auth';
import { checkMedia, cleanSection } from './content/clean';
import { sectionFor } from './content/registry';
import { FOOTER_SECTIONS, FOOTER_SETTINGS } from './footer-parts';
import { checkSite } from './footer-check';
import { FormError, errorMessage } from './form-data';
import { settingValue } from './setting-value';
import { tableTag } from './supabase';
import { createClient } from './supabase-server';

export type SaveFooterResult = { ok: true; message: string } | { ok: false; error: string };

type Posted = {
  settings?: Record<string, unknown>;
  sections?: Record<string, { visible?: unknown; data?: unknown }>;
};

/**
 * Admin → Footer: the settings and the sections of the footer in one save.
 * Everything is checked first, so a mistake in one field stores none of them.
 */
export async function saveFooter(json: string): Promise<SaveFooterResult> {
  const user = await requireRole('editor');
  try {
    let posted: Posted;
    try {
      posted = JSON.parse(json) as Posted;
    } catch {
      throw new FormError('The form did not send its data. Reload the page and try again.');
    }
    const supabase = await createClient();

    // The sections: links, texts, logo and profiles.
    const media = new Set<string>();
    const sections: Record<string, { data: Record<string, unknown>; visible: boolean }> = {};
    for (const id of FOOTER_SECTIONS) {
      const sent = posted.sections?.[id];
      if (!sent) continue;
      const spec = sectionFor('site', id)!;
      sections[id] = {
        data: cleanSection(spec, sent.data, media),
        visible: spec.hideable === false || sent.visible === true,
      };
    }
    await checkMedia(supabase, media);
    await checkSite(supabase, sections);

    // The settings: contact details, social links and texts, which only an admin changes.
    const typed = Object.entries(posted.settings ?? {}).filter(([key]) =>
      FOOTER_SETTINGS.includes(key),
    );
    if (typed.length && !roleAtLeast(user.role, 'admin')) {
      throw new FormError('Only an admin can change the contact details and social links.');
    }
    const { data: rows, error } = await supabase
      .from('settings')
      .select('key, value')
      .in('key', FOOTER_SETTINGS);
    if (error) throw error;
    const current = new Map((rows ?? []).map((r) => [r.key as string, r.value as unknown]));
    const changed: { key: string; before: unknown; value: unknown }[] = [];
    for (const [key, raw] of typed) {
      const before = current.get(key);
      if (!current.has(key) || typeof raw !== 'string') continue;
      if (raw.trim() === String(before ?? '').trim()) continue;
      changed.push({ key, before, value: await settingValue(supabase, key, raw.trim(), before) });
    }

    const now = new Date().toISOString();
    const saved: string[] = [];
    for (const { key, before, value } of changed) {
      const { error } = await supabase
        .from('settings')
        .update({ value, updated_by: user.id, updated_at: now })
        .eq('key', key);
      if (error) throw error;
      await writeAudit(user.id, 'update', 'setting', null, { key, value: before }, { key, value });
      saved.push(settingLabel(key));
    }

    const { data: stored, error: readError } = await supabase
      .from('site_content')
      .select('key, data, is_enabled')
      .in(
        'key',
        Object.keys(sections).map((id) => `site.${id}`),
      );
    if (readError) throw readError;
    for (const [id, { data, visible }] of Object.entries(sections)) {
      const key = `site.${id}`;
      const before = (stored ?? []).find((r) => r.key === key);
      const row = { key, data, is_enabled: visible };
      const { error } = await supabase
        .from('site_content')
        .upsert({ ...row, updated_by: user.id, updated_at: now });
      if (error) throw error;
      await writeAudit(user.id, before ? 'update' : 'create', 'site_content', null, before, row);
      saved.push(sectionFor('site', id)!.label.replace(/^Footer: /, ''));
    }

    if (saved.length === 0) return { ok: true, message: 'Nothing changed.' };
    updateTag(tableTag('settings'));
    updateTag(tableTag('site_content'));
    revalidatePath('/', 'layout');
    return { ok: true, message: `Saved ${saved.join(', ')}. The website shows it now.` };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}
