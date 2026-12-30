'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { createClient } from './supabase-server';
import { getCurrentUser, requireRole, roleAtLeast } from './auth';
import { writeAudit } from './audit';
import { check, runAndReturn } from './action-flow';
import { FormError, bool, errorMessage, text, uuid } from './form-data';
import {
  ListingFormError,
  freeSlug,
  parseListingForm,
  writeAmenities,
  writeHours,
} from './listing-input';
import { SITE_REVIEW_MAX, type FieldErrors } from './listing-rules';
import { reportError } from './queries';
import { checkListingEmail } from './email-domain';
import { siteReviewStep } from './site-reviews';
import type { Supabase } from './listing-image-store';
import { SEARCH_TAG } from './supabase';
import { notifyListingDecisions, notifyListingSubmitted } from './listing-notifications';
import { notifyIndexNow } from './indexnow';

const STATUSES = ['approved', 'pending', 'draft', 'rejected', 'suspended'] as const;
const VERIFICATIONS = ['unverified', 'pending', 'verified', 'rejected'] as const;

function pick<T extends readonly string[]>(
  value: string | null,
  allowed: T,
  label: string,
): T[number] {
  if (value && (allowed as readonly string[]).includes(value)) return value as T[number];
  throw new FormError(`Choose a ${label}.`);
}

/** What the form page does next: the listing is saved, or this is what is wrong. */
export type SaveResult =
  | { ok: true; id: string; status: string; message: string }
  | {
      ok: false;
      error: string;
      fields?: FieldErrors;
      signedOut?: true;
      /** The owner's own listing this one repeats; they can open it or say it is another branch. */
      duplicate?: { id: string; name: string; error: string };
    };

const SIGNED_OUT: SaveResult = {
  ok: false,
  signedOut: true,
  error:
    'You have been signed out. Sign in again in another tab, then come back here and press the button once more. Everything you typed is still here.',
};

/** Runs a save and turns a failure into a message, as the form stays on screen. */
async function report(save: () => Promise<SaveResult>): Promise<SaveResult> {
  try {
    return await save();
  } catch (e) {
    if (e instanceof ListingFormError) return { ok: false, error: e.message, fields: e.fields };
    if (!(e instanceof FormError)) console.error('[listings] save failed:', e);
    return { ok: false, error: errorMessage(e) };
  }
}

const plain = (v: unknown) =>
  typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').toLowerCase() : '';

/** This owner's other listing with the same name in the same city, if there is one. */
async function sameListing(
  supabase: Supabase,
  userId: string,
  id: string,
  row: { name: string; city_id?: unknown; requested_city?: unknown },
) {
  const name = plain(row.name);
  const typed = plain(row.requested_city);
  if (!row.city_id && !typed) return null;
  const own = check(
    await supabase
      .from('listings')
      .select('id, name, status, city_id, requested_city')
      .eq('owner_user_id', userId)
      .neq('id', id)
      .order('created_at', { ascending: false })
      .limit(1000),
  );
  return (
    own?.find(
      (l) =>
        plain(l.name) === name &&
        (row.city_id ? l.city_id === row.city_id : plain(l.requested_city) === typed),
    ) ?? null
  );
}

/** Public pages show listings almost everywhere, so a change refreshes them all. */
function refreshSite() {
  updateTag(SEARCH_TAG);
  revalidatePath('/', 'layout');
}

/** A logo and a cover are required, but are saved on their own (listing-image-actions.ts). */
async function requireImages(supabase: Supabase, listingId: string) {
  const images = check(
    await supabase
      .from('listing_images')
      .select('kind')
      .eq('listing_id', listingId)
      .in('kind', ['logo', 'cover']),
  );
  const missing = (['logo', 'cover'] as const).filter((k) => !images?.some((i) => i.kind === k));
  if (missing.length) {
    throw new ListingFormError(
      Object.fromEntries(missing.map((k) => [k, k === 'logo' ? 'Add a logo.' : 'Add a cover.'])),
    );
  }
}

/** Inserts a listing; a slug taken by a listing this person cannot see gets a random ending. */
async function insertListing(supabase: Supabase, row: Record<string, unknown> & { slug: string }) {
  const first = await supabase.from('listings').insert(row).select('*').single();
  if (first.error?.code !== '23505' || !first.error.message.includes('slug')) return check(first);
  const slug = `${row.slug}-${crypto.randomUUID().slice(0, 6)}`;
  return check(
    await supabase
      .from('listings')
      .insert({ ...row, slug })
      .select('*')
      .single(),
  );
}

/**
 * Admin create/update. Staff may set every field, including publishing ones.
 *
 * A new listing is first saved as a draft, whatever status was chosen, because
 * its images can only be attached to a listing that exists. The page uploads
 * them and saves again, and that second save sets the status.
 */
export async function saveListingAsStaff(fd: FormData): Promise<SaveResult> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!roleAtLeast(user.role, 'moderator')) {
    return { ok: false, error: 'You do not have permission to do that.' };
  }
  return report(async () => {
    const supabase = await createClient();
    const id = uuid(fd, 'id');
    if (!id) throw new FormError('Reload the page and try again.');
    const status = pick(text(fd, 'status', 20), STATUSES, 'status');
    // What is on the site, or on its way there, must be filled in. A listing
    // that is refused, hidden or a draft can be saved as it is.
    const complete = status === 'approved' || status === 'pending';
    const {
      row: base,
      hours,
      amenities,
    } = await parseListingForm(fd, supabase, {
      complete,
      terms: false,
    });
    // The reason is emailed to the owner and shown on their dashboard, so it
    // is kept only while the listing is rejected.
    const rejectionNote = status === 'rejected' ? text(fd, 'rejection_note', 1000) : null;
    if (status === 'rejected' && !rejectionNote) {
      throw new ListingFormError({
        rejection_note: 'Give a reason for rejecting. The owner sees it in their email.',
      });
    }
    if (status === 'approved' && !base.city_id) {
      throw new ListingFormError({
        city_id: 'Choose a city from the list before approving. Add it under Locations if needed.',
      });
    }

    const row = {
      ...base,
      status,
      rejection_note: rejectionNote,
      verification: pick(text(fd, 'verification', 20), VERIFICATIONS, 'verification'),
      is_featured: bool(fd, 'is_featured'),
      show_social: bool(fd, 'show_social'),
      seo_title: text(fd, 'seo_title', 200),
      seo_description: text(fd, 'seo_description', 300),
      slug: await freeSlug(supabase, text(fd, 'slug', 120) ?? base.name, id),
      last_updated_by: user.id,
    };

    const before = check(await supabase.from('listings').select('*').eq('id', id).maybeSingle());
    if (!before) {
      const after = await insertListing(supabase, {
        ...row,
        id,
        status: 'draft',
        rejection_note: null,
        created_by: user.id,
      });
      await writeHours(supabase, id, hours);
      await writeAmenities(supabase, id, amenities);
      await writeAudit(user.id, 'create', 'listing', id, null, after);
      return { ok: true, id, status: 'draft', message: `Saved ${row.name} as a draft.` };
    }

    if (complete) await requireImages(supabase, id);
    const patch = {
      ...row,
      // Publishing stamps the date once; re-approving must not reorder the feed.
      published_at:
        status === 'approved' && !before.published_at
          ? new Date().toISOString()
          : before.published_at,
    };
    const after = check(
      await supabase.from('listings').update(patch).eq('id', id).select('*').maybeSingle(),
    );
    if (!after) throw new FormError('The listing could not be saved.');
    await writeHours(supabase, id, hours);
    await writeAmenities(supabase, id, amenities);
    await writeAudit(user.id, 'update', 'listing', id, before, after);
    // Approved listings are public; one leaving that state has changed for search too.
    if (status === 'approved' || before.status === 'approved') {
      notifyIndexNow([`/listing/${after.slug}`]);
    }
    let message = `Saved ${row.name}.`;
    if ((status === 'approved' || status === 'rejected') && before.status !== status) {
      await notifyListingDecisions(supabase, [after], status, rejectionNote);
      if (after.owner_user_id) message += ' The owner is being emailed.';
    }
    refreshSite();
    return { ok: true, id, status, message };
  });
}

export async function deleteListing(fd: FormData) {
  const user = await requireRole('admin');
  await runAndReturn('/admin/listings', async () => {
    const id = uuid(fd, 'id');
    if (!id) throw new FormError('Nothing selected.');
    const supabase = await createClient();
    const before = check(await supabase.from('listings').select('*').eq('id', id).maybeSingle());
    if (!before) throw new FormError('Listing not found.');
    check(await supabase.from('listings').delete().eq('id', id));
    await writeAudit(user.id, 'delete', 'listing', id, before, null);
    return `Deleted ${before.name}.`;
  });
}

// ---------------------------------------------------------------------------
// Business owners
// ---------------------------------------------------------------------------
// Owners can never publish, verify or feature their own listing. The RLS
// insert/update policies enforce the same thing at the database.

/**
 * Saves an owner's listing. `intent` is "draft" (Save draft: only the name is
 * needed) or "submit".
 *
 * Submitting a new listing takes two saves, as its images can only be attached
 * to a listing that exists: the first checks the form and stores a draft, the
 * page uploads the images, and the second sends the draft for review. The page
 * picks the id, so pressing the button twice cannot make two listings, and if
 * the connection drops in between the draft is on the dashboard.
 */
export async function saveOwnListing(fd: FormData): Promise<SaveResult> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  return report(async () => {
    const supabase = await createClient();
    const id = uuid(fd, 'id');
    if (!id) throw new FormError('Reload the page and try again.');
    const { data: own } = await supabase
      .from('listings')
      .select('id, owner_user_id, status, email')
      .eq('id', id)
      .maybeSingle();
    if (own && own.owner_user_id !== user.id) throw new FormError('Listing not found.');

    const inReview = own && own.status !== 'draft' && own.status !== 'rejected';
    // "Save draft" is for a listing that has not been sent; anything else has
    // been seen by our team or the public and must stay complete.
    const submit = text(fd, 'intent', 10) !== 'draft' || (own && own.status !== 'draft');
    // Asked once per person, when they send a new listing.
    const siteReview =
      submit && (!own || own.status === 'draft') ? await siteReviewStep(supabase, user.id) : null;
    const {
      row: base,
      hours,
      amenities,
    } = await parseListingForm(fd, supabase, {
      complete: !!submit,
      terms: !inReview,
      siteReview,
    });
    // The same business sent twice from two forms. Another branch may share the name.
    if ((!own || own.status === 'draft') && !bool(fd, 'another_branch')) {
      const same = await sameListing(supabase, user.id, id, base);
      if (same) {
        const unsent = same.status === 'draft';
        return {
          ok: false,
          error: '',
          duplicate: {
            id: same.id as string,
            name: same.name as string,
            error: unsent
              ? 'You already have a draft of this business.'
              : 'You already sent this business.',
          },
        };
      }
    }
    // A listing already in review keeps the address it was accepted with.
    const email = base.email as string | null;
    if (submit && email && !(inReview && own.email === email)) {
      const wrong = await checkListingEmail(supabase, email);
      if (wrong) throw new ListingFormError({ email: wrong });
    }

    if (!own) {
      await insertListing(supabase, {
        ...base,
        id,
        slug: await freeSlug(supabase, base.name),
        owner_user_id: user.id,
        created_by: user.id,
        last_updated_by: user.id,
        status: 'draft',
        verification: 'unverified',
      });
    } else {
      if (submit) await requireImages(supabase, id);
      // Sending a draft, or a rejected listing again, puts it in review. The
      // owner update policy allows exactly those two changes (0029, 0030).
      const send = submit && !inReview;
      const updated = check(
        await supabase
          .from('listings')
          .update({
            ...base,
            last_updated_by: user.id,
            ...(own.status === 'draft' ? { slug: await freeSlug(supabase, base.name, id) } : {}),
            ...(send ? { status: 'pending', rejection_note: null } : {}),
          })
          .eq('id', id)
          .eq('owner_user_id', user.id)
          .select('id'),
      );
      if (!updated?.length) throw new FormError('The listing could not be saved.');
    }
    await writeHours(supabase, id, hours);
    await writeAmenities(supabase, id, amenities);

    if (!own || !submit) {
      return {
        ok: true,
        id,
        status: 'draft',
        message: `${base.name} was saved as a draft. Continue whenever you like.`,
      };
    }
    if (inReview) {
      if (own.status === 'approved') refreshSite();
      return { ok: true, id, status: own.status, message: `Saved ${base.name}.` };
    }
    const stars = Number(text(fd, 'site_rating', 1));
    if (siteReview && stars) {
      const { error } = await supabase.from('site_reviews').insert({
        user_id: user.id,
        listing_id: id,
        author_name: user.displayName,
        rating: stars,
        body: text(fd, 'site_review', SITE_REVIEW_MAX),
      });
      // The listing is in; a lost review must not make it look as if it failed.
      if (error?.code !== '23505') reportError('site_reviews.insert', error);
    }
    const resubmitted = own.status === 'rejected';
    notifyListingSubmitted({
      listingId: id,
      name: base.name,
      cityId: base.city_id,
      categoryId: base.category_id,
      submitter: { email: user.email, name: user.displayName },
      resubmitted,
    });
    return {
      ok: true,
      id,
      status: 'pending',
      message: resubmitted
        ? `${base.name} was resubmitted and is under review again.`
        : `${base.name} has been sent. Please wait for approval.`,
    };
  });
}
