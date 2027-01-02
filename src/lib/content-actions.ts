'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from './supabase-server';
import { requireRole } from './auth';
import { writeAudit } from './audit';
import { FormError, errorMessage } from './form-data';
import { tableTag } from './supabase';
import { checkMedia, cleanSection } from './content/clean';
import { sectionFor } from './content/registry';
import { defaultSection, readStoredSection } from './content/schema';
import { checkSite } from './footer-check';
import { keepOriginals, refuseLocked } from './site-edit-data';
import { pageOfText } from './site-parts';

// Admin → Content. Each action re-checks the role: a Server Action is a public
// endpoint, so the admin layout's check does not protect it. RLS (0027)
// enforces it a third time.

type Outcome = { ok?: string; error?: string };

/** The FAQs and Footer pages edit sections too, and get the person back afterwards. */
const BACK = /^\/admin\/(?:faqs|footer)(?:\?[\w=&.-]*)?$/;

function editorUrl(page: string, section: string, outcome: Outcome, back?: unknown) {
  const base =
    typeof back === 'string' && BACK.test(back) ? back : `/admin/content/${page}/${section}`;
  const q = new URLSearchParams(outcome as Record<string, string>);
  return `${base}${base.includes('?') ? '&' : '?'}${q.toString()}`;
}

/** Everything that renders site content: the public pages, all of them cached. */
function expire() {
  updateTag(tableTag('site_content'));
  revalidatePath('/', 'layout');
}

/** Saves one section. Bound to (page, section) by the editor page. */
export async function saveContent(page: string, section: string, fd: FormData): Promise<void> {
  const user = await requireRole('editor');
  const spec = sectionFor(page, section);
  if (!spec) redirect('/admin/content?error=Unknown%20section.');

  let outcome: { ok?: string; error?: string };
  try {
    let raw: unknown;
    try {
      raw = JSON.parse(String(fd.get('data') ?? ''));
    } catch {
      throw new FormError('The form did not send its data. Reload the page and try again.');
    }
    const media = new Set<string>();
    // A page that edits one part of a section names it; the rest stays as stored.
    const only = String(fd.get('only') ?? '')
      .split(',')
      .filter((key) => key in spec.fields);
    const part = only.length
      ? {
          ...spec,
          fields: Object.fromEntries(only.map((key) => [key, spec.fields[key]!])),
        }
      : spec;
    let data = cleanSection(part, raw, media);

    const supabase = await createClient();
    await checkMedia(supabase, media);

    const key = `${page}.${section}`;
    await refuseLocked(supabase, pageOfText(key));
    if (page !== 'site') await keepOriginals(supabase);
    const { data: before } = await supabase
      .from('site_content')
      .select('key, data, is_enabled')
      .eq('key', key)
      .maybeSingle();
    if (only.length) data = { ...readStoredSection(spec, before?.data), ...data };
    const visible =
      spec.hideable === false
        ? true
        : only.length
          ? (before?.is_enabled ?? true)
          : fd.get('visible') === 'on';
    if (page === 'site') await checkSite(supabase, { [section]: { data, visible } });
    const { data: after, error } = await supabase
      .from('site_content')
      .upsert({
        key,
        data,
        is_enabled: visible,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      })
      .select('key, data, is_enabled')
      .single();
    if (error) throw error;

    await writeAudit(user.id, before ? 'update' : 'create', 'site_content', null, before, after);
    expire();
    outcome = { ok: `Saved ${spec.label}. The live site shows it now.` };
  } catch (e) {
    outcome = { error: errorMessage(e) };
  }
  redirect(editorUrl(page, section, outcome, fd.get('back')));
}

/** Deletes the override, so the section renders its built-in defaults again. */
export async function resetContent(page: string, section: string, fd?: FormData): Promise<void> {
  const user = await requireRole('editor');
  const spec = sectionFor(page, section);
  if (!spec) redirect('/admin/content?error=Unknown%20section.');

  let outcome: { ok?: string; error?: string };
  try {
    const supabase = await createClient();
    if (page === 'site') {
      await checkSite(supabase, { [section]: { data: defaultSection(spec), visible: true } });
    }
    const key = `${page}.${section}`;
    await refuseLocked(supabase, pageOfText(key));
    if (page !== 'site') await keepOriginals(supabase);
    const { data: before, error } = await supabase
      .from('site_content')
      .delete()
      .eq('key', key)
      .select('key, data, is_enabled')
      .maybeSingle();
    if (error) throw error;
    if (before) await writeAudit(user.id, 'delete', 'site_content', null, before, null);
    expire();
    outcome = { ok: `${spec.label} is back to its original content.` };
  } catch (e) {
    outcome = { error: errorMessage(e) };
  }
  redirect(editorUrl(page, section, outcome, fd?.get('back')));
}
