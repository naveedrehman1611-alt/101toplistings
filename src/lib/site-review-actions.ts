'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from './supabase-server';
import { requireRole } from './auth';
import { writeAudit } from './audit';
import { check, runAndReturn } from './action-flow';
import { FormError, text, uuid } from './form-data';
import { updateSetting } from './admin-actions';
import { ASK_KEY, STARS_KEY, TRUSTPILOT_KEY } from './site-reviews';

const PAGE = '/admin/site-reviews';

// Each action re-checks the role itself: a Server Action is a public endpoint.
// RLS enforces it again.

/** Approves, rejects or deletes a review of the website. */
export async function moderateSiteReview(fd: FormData) {
  const user = await requireRole('moderator');
  const asked = text(fd, 'back', 200);
  const back = asked?.startsWith(PAGE) ? asked : PAGE;
  await runAndReturn(back, async () => {
    const id = uuid(fd, 'id');
    if (!id) throw new FormError('Nothing selected.');
    const decision = text(fd, 'decision', 20);
    const supabase = await createClient();
    const before = check(
      await supabase.from('site_reviews').select('*').eq('id', id).maybeSingle(),
    );
    if (!before) throw new FormError('Review not found.');

    if (decision === 'delete') {
      check(await supabase.from('site_reviews').delete().eq('id', id));
      await writeAudit(user.id, 'delete', 'site_review', id, before, null);
      revalidatePath('/');
      return 'Review deleted.';
    }
    if (decision !== 'approve' && decision !== 'reject') throw new FormError('Unknown action.');
    const after = check(
      await supabase
        .from('site_reviews')
        .update({
          status: decision === 'approve' ? 'approved' : 'rejected',
          moderated_by: user.id,
          moderated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select('*')
        .maybeSingle(),
    );
    await writeAudit(user.id, decision, 'site_review', id, before, after);
    revalidatePath('/');
    return decision === 'approve'
      ? 'Review approved. It now counts in the home page badge.'
      : 'Review rejected.';
  });
}

/**
 * Sets one of the two switches of the review step: whether the listing form
 * shows it, and whether stars are needed. Each leaves the other as it is.
 */
export async function setSiteReviewStep(fd: FormData) {
  await requireRole('admin');
  await runAndReturn(PAGE, async () => {
    const stars = fd.get('switch') === 'stars';
    const on = fd.get('on') === 'yes';
    const res = await updateSetting(stars ? STARS_KEY : ASK_KEY, on ? 'true' : 'false');
    if (!res.ok) throw new FormError(res.error);
    if (stars) return on ? 'Stars are now required.' : 'Stars are now optional.';
    return on
      ? 'New listings now ask for a review of the website.'
      : 'The listing form no longer asks for a review.';
  });
}

/** Saves the address of our Trustpilot page, or clears it. */
export async function setTrustpilotLink(fd: FormData) {
  await requireRole('admin');
  await runAndReturn(PAGE, async () => {
    const url = text(fd, 'url', 300) ?? '';
    const res = await updateSetting(TRUSTPILOT_KEY, url);
    if (!res.ok) throw new FormError(res.error);
    return url ? 'Trustpilot link saved.' : 'Trustpilot link removed.';
  });
}
