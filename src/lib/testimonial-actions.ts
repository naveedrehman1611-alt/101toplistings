'use server';

import { createClient } from './supabase-server';
import { requireRole } from './auth';
import { writeAudit } from './audit';
import { check, runAndReturn } from './action-flow';
import { checkLink } from './link-rules';
import { FormError, bool, num, required, text, uuid } from './form-data';

// Each action re-checks the role itself: a Server Action is a public endpoint,
// so the admin layout's check does not protect it. RLS enforces it a third time.

const PAGE = '/admin/testimonials';

/** A typed address without https:// gets it, so "example.com" works. */
function website(fd: FormData): string | null {
  const typed = text(fd, 'company_url', 500);
  if (!typed) return null;
  const full = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`;
  // Checked here first: checkLink's own message also offers a path on this site.
  if (!URL.canParse(full) || !new URL(full).hostname.includes('.')) {
    throw new FormError('The website address must look like https://example.com.');
  }
  return checkLink(full, 'The website address').url;
}

export async function saveTestimonial(fd: FormData) {
  const user = await requireRole('editor');
  await runAndReturn(PAGE, async () => {
    const supabase = await createClient();
    const id = uuid(fd, 'id');
    const rating = num(fd, 'rating', 'Stars');
    if (!rating || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new FormError('Choose 1 to 5 stars.');
    }
    const row = {
      person_name: required(fd, 'person_name', 'Name', 120),
      quote: required(fd, 'quote', 'Review', 1000).replace(/\r\n?/g, '\n'),
      rating,
      company_name: text(fd, 'company_name', 120),
      company_url: website(fd),
      company_does: text(fd, 'company_does', 160),
      photo_id: uuid(fd, 'photo_id'),
      logo_id: uuid(fd, 'logo_id'),
      is_published: bool(fd, 'is_published'),
    };
    if (row.company_url && !row.company_name) {
      throw new FormError('Add the website’s name: it is the text of its link.');
    }
    const before = id
      ? check(await supabase.from('testimonials').select('*').eq('id', id).maybeSingle())
      : null;
    if (id && !before) throw new FormError('Testimonial not found.');
    let after;
    if (id) {
      after = check(
        await supabase.from('testimonials').update(row).eq('id', id).select('*').single(),
      );
    } else {
      // A new one goes last.
      const last = check(
        await supabase
          .from('testimonials')
          .select('sort_order')
          .order('sort_order', { ascending: false })
          .limit(1),
      ) as { sort_order: number }[] | null;
      after = check(
        await supabase
          .from('testimonials')
          .insert({ ...row, sort_order: (last?.[0]?.sort_order ?? 0) + 10 })
          .select('*')
          .single(),
      );
    }
    await writeAudit(user.id, id ? 'update' : 'create', 'testimonial', after.id, before, after);
    return `${id ? 'Saved' : 'Added'} the testimonial of ${row.person_name}.`;
  });
}

export async function deleteTestimonial(fd: FormData) {
  const user = await requireRole('editor');
  await runAndReturn(PAGE, async () => {
    const supabase = await createClient();
    const id = uuid(fd, 'id');
    if (!id) throw new FormError('Nothing selected.');
    const before = check(
      await supabase.from('testimonials').select('*').eq('id', id).maybeSingle(),
    );
    if (!before) throw new FormError('Testimonial not found.');
    check(await supabase.from('testimonials').delete().eq('id', id));
    await writeAudit(user.id, 'delete', 'testimonial', id, before, null);
    return `Deleted the testimonial of ${before.person_name}.`;
  });
}

/** Shows or hides one without opening it. */
export async function toggleTestimonial(fd: FormData) {
  const user = await requireRole('editor');
  await runAndReturn(PAGE, async () => {
    const supabase = await createClient();
    const id = uuid(fd, 'id');
    if (!id) throw new FormError('Nothing selected.');
    const is_published = fd.get('show') === 'yes';
    const after = check(
      await supabase
        .from('testimonials')
        .update({ is_published })
        .eq('id', id)
        .select('id, person_name, is_published')
        .maybeSingle(),
    );
    if (!after) throw new FormError('Testimonial not found.');
    await writeAudit(
      user.id,
      'update',
      'testimonial',
      id,
      { ...after, is_published: !is_published },
      after,
    );
    return `${after.person_name} is ${is_published ? 'shown on' : 'hidden from'} the home page.`;
  });
}

/** Moves one up or down, and numbers the whole list again so the order is never tied. */
export async function moveTestimonial(fd: FormData) {
  await requireRole('editor');
  await runAndReturn(PAGE, async () => {
    const supabase = await createClient();
    const id = uuid(fd, 'id');
    const rows = (check(
      await supabase
        .from('testimonials')
        .select('id, sort_order')
        .order('sort_order')
        .order('created_at', { ascending: false }),
    ) ?? []) as { id: string; sort_order: number }[];
    const from = rows.findIndex((r) => r.id === id);
    if (from === -1) throw new FormError('Testimonial not found.');
    const to = from + (fd.get('direction') === 'up' ? -1 : 1);
    if (to < 0 || to >= rows.length) return 'Already there.';
    const [row] = rows.splice(from, 1);
    rows.splice(to, 0, row!);
    for (const [i, r] of rows.entries()) {
      const sort_order = (i + 1) * 10;
      if (r.sort_order !== sort_order) {
        check(await supabase.from('testimonials').update({ sort_order }).eq('id', r.id));
      }
    }
    return 'Order saved.';
  });
}
