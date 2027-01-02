'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { createClient } from './supabase-server';
import { requireRole } from './auth';
import { writeAudit } from './audit';
import { check, runAndReturn } from './action-flow';
import { checkLink } from './link-rules';
import { tableTag } from './supabase';
import { FormError, bool, errorMessage, required, slugFrom, text, uuid } from './form-data';

// Each action re-checks the role itself: a Server Action is a public endpoint,
// so the admin layout's check does not protect it. RLS enforces it a third time.

const PAGE = '/admin/projects';
const GALLERY_MAX = 12;

/** Projects show on their own pages, About, two service pages, the footer and the sitemap. */
const SCOPE = {
  tags: [tableTag('projects')],
  paths: [{ path: '/', type: 'layout' as const }],
};

const long = (fd: FormData, key: string) => (text(fd, key, 3000) ?? '').replace(/\r\n?/g, '\n');

/** A typed address without https:// gets it, so "example.com" works. */
function website(fd: FormData): string | null {
  const typed = text(fd, 'website_url', 500);
  if (!typed) return null;
  const full = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`;
  if (!URL.canParse(full) || !new URL(full).hostname.includes('.')) {
    throw new FormError('The website address must look like https://example.com.');
  }
  return checkLink(full, 'The website address').url;
}

export type SaveProjectResult =
  { ok: true; id: string; message: string } | { ok: false; error: string };

/** Answers with the outcome instead of a redirect, so an error never costs the text. */
export async function saveProject(fd: FormData): Promise<SaveProjectResult> {
  const user = await requireRole('editor');
  try {
    const supabase = await createClient();
    const id = uuid(fd, 'id');

    const gallery = [
      ...new Set(
        fd
          .getAll('gallery')
          .filter((v): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)),
      ),
    ];
    if (gallery.length > GALLERY_MAX) throw new FormError(`At most ${GALLERY_MAX} pictures.`);

    const row = {
      name: required(fd, 'name', 'Name', 120),
      slug: slugFrom(fd),
      summary: text(fd, 'summary', 300) ?? '',
      client_name: text(fd, 'client_name', 120),
      website_url: website(fd),
      cover_id: uuid(fd, 'cover_id'),
      logo_id: uuid(fd, 'logo_id'),
      gallery,
      client_text: long(fd, 'client_text'),
      need_text: long(fd, 'need_text'),
      web_line: text(fd, 'web_line', 300) ?? '',
      web_points: long(fd, 'web_points'),
      seo_line: text(fd, 'seo_line', 300) ?? '',
      seo_points: long(fd, 'seo_points'),
      results: long(fd, 'results'),
      seo_title: text(fd, 'seo_title', 200),
      seo_description: text(fd, 'seo_description', 400),
      on_web: bool(fd, 'on_web'),
      on_seo: bool(fd, 'on_seo'),
      on_about: bool(fd, 'on_about'),
      testimonial_id: uuid(fd, 'testimonial_id'),
      is_published: bool(fd, 'is_published'),
    };
    if (row.is_published && !row.summary) {
      throw new FormError('Write the short description before you show the project.');
    }

    const before = id
      ? check(await supabase.from('projects').select('*').eq('id', id).maybeSingle())
      : null;
    if (id && !before) throw new FormError('Project not found.');
    const { data: same } = await supabase
      .from('projects')
      .select('id, name')
      .eq('slug', row.slug)
      .limit(1);
    if (same?.length && same[0]!.id !== id) {
      throw new FormError(
        `/projects/${row.slug} is the address of ${same[0]!.name}. Choose another address.`,
      );
    }

    let after;
    if (id) {
      after = check(await supabase.from('projects').update(row).eq('id', id).select('*').single());
    } else {
      // A new one goes last.
      const last = check(
        await supabase
          .from('projects')
          .select('sort_order')
          .order('sort_order', { ascending: false })
          .limit(1),
      ) as { sort_order: number }[] | null;
      after = check(
        await supabase
          .from('projects')
          .insert({ ...row, sort_order: (last?.[0]?.sort_order ?? 0) + 10 })
          .select('*')
          .single(),
      );
    }
    // Links to the old address keep working.
    if (before?.is_published && row.is_published && before.slug !== row.slug) {
      await supabase.from('redirects').upsert(
        {
          source: `/projects/${before.slug}`,
          destination: `/projects/${row.slug}`,
          status_code: 301,
        },
        { onConflict: 'source' },
      );
    }
    await writeAudit(user.id, id ? 'update' : 'create', 'project', after.id, before, after);
    for (const tag of SCOPE.tags) updateTag(tag);
    revalidatePath('/', 'layout');
    return {
      ok: true,
      id: after.id,
      message: row.is_published
        ? `Saved ${row.name}. The website shows it now.`
        : `Saved ${row.name}. It is a draft: visitors do not see it.`,
    };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

export async function deleteProject(fd: FormData) {
  const user = await requireRole('editor');
  await runAndReturn(
    PAGE,
    async () => {
      const supabase = await createClient();
      const id = uuid(fd, 'id');
      if (!id) throw new FormError('Nothing selected.');
      const before = check(await supabase.from('projects').select('*').eq('id', id).maybeSingle());
      if (!before) throw new FormError('Project not found.');
      check(await supabase.from('projects').delete().eq('id', id));
      await writeAudit(user.id, 'delete', 'project', id, before, null);
      return `Deleted ${before.name}.`;
    },
    SCOPE,
  );
}

/** Shows or hides one without opening it. */
export async function toggleProject(fd: FormData) {
  const user = await requireRole('editor');
  await runAndReturn(
    PAGE,
    async () => {
      const supabase = await createClient();
      const id = uuid(fd, 'id');
      if (!id) throw new FormError('Nothing selected.');
      const is_published = fd.get('show') === 'yes';
      const before = check(
        await supabase
          .from('projects')
          .select('id, name, summary, is_published')
          .eq('id', id)
          .maybeSingle(),
      );
      if (!before) throw new FormError('Project not found.');
      if (is_published && !before.summary) {
        throw new FormError('Write the short description before you show the project.');
      }
      check(await supabase.from('projects').update({ is_published }).eq('id', id));
      await writeAudit(user.id, 'update', 'project', id, before, { ...before, is_published });
      return `${before.name} is ${is_published ? 'shown on' : 'hidden from'} the website.`;
    },
    SCOPE,
  );
}

/** Moves one up or down, and numbers the whole list again so the order is never tied. */
export async function moveProject(fd: FormData) {
  await requireRole('editor');
  await runAndReturn(
    PAGE,
    async () => {
      const supabase = await createClient();
      const id = uuid(fd, 'id');
      const rows = (check(
        await supabase
          .from('projects')
          .select('id, sort_order')
          .order('sort_order')
          .order('created_at', { ascending: false }),
      ) ?? []) as { id: string; sort_order: number }[];
      const from = rows.findIndex((r) => r.id === id);
      if (from === -1) throw new FormError('Project not found.');
      const to = from + (fd.get('direction') === 'up' ? -1 : 1);
      if (to < 0 || to >= rows.length) return 'Already there.';
      const [row] = rows.splice(from, 1);
      rows.splice(to, 0, row!);
      for (const [i, r] of rows.entries()) {
        const sort_order = (i + 1) * 10;
        if (r.sort_order !== sort_order) {
          check(await supabase.from('projects').update({ sort_order }).eq('id', r.id));
        }
      }
      return 'Order saved.';
    },
    SCOPE,
  );
}
