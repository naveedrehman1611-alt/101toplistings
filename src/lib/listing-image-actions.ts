'use server';

import { createClient } from './supabase-server';
import { getCurrentUser, roleAtLeast, type CurrentUser } from './auth';
import { writeAudit } from './audit';
import { check } from './action-flow';
import { FormError, errorMessage, text, uuid } from './form-data';
import { readImageUpload } from './media-upload';
import {
  discardMedia,
  storeListingMedia,
  type MediaRef,
  type Supabase,
} from './listing-image-store';
import { mediaUrl } from './media';
import {
  LISTING_IMAGE_MAX_BYTES,
  OWNER_MAX_GALLERY,
  STAFF_MAX_GALLERY,
} from './listing-image-limits';

/**
 * Cover, logo and gallery images for one listing, each in a request of its own.
 * The listing form calls these between its saves, from the admin (moderators
 * and above, any listing) and from the owner's dashboard (their own listing
 * only). The form says which it came from, but that only picks the check to
 * run; it grants nothing. RLS (0008 listing_images, 0015 storage and media)
 * enforces the same rules again.
 *
 * They answer with the outcome rather than redirecting, so one failed image
 * does not take the rest of the form with it. Cached pages are refreshed by the
 * save that follows.
 */

export type ImageResult = { ok: true; id: string; url: string } | { ok: false; error: string };

const KINDS = ['cover', 'logo', 'gallery'] as const;
type Kind = (typeof KINDS)[number];

type Target = { user: CurrentUser; listingId: string; staff: boolean };

async function authorise(fd: FormData): Promise<Target> {
  const listingId = uuid(fd, 'listing_id');
  if (!listingId) throw new FormError('Listing missing.');
  const user = await getCurrentUser();
  if (!user) throw new FormError('You have been signed out. Sign in again in another tab.');
  const staff = text(fd, 'context', 10) === 'admin';
  if (staff && !roleAtLeast(user.role, 'moderator')) {
    throw new FormError('You do not have permission to do that.');
  }
  return { user, listingId, staff };
}

async function report(what: string, run: () => Promise<ImageResult>): Promise<ImageResult> {
  try {
    return await run();
  } catch (e) {
    if (!(e instanceof FormError)) console.error(`[listings] image ${what} failed:`, e);
    return { ok: false, error: errorMessage(e) };
  }
}

/**
 * Staff writes are audited like every other admin write. Owner writes are not,
 * matching updateOwnListing: audit_logs only accepts rows from moderators (0011),
 * so an owner's insert would be silently refused by RLS anyway.
 */
async function audit(
  t: Target,
  action: Parameters<typeof writeAudit>[1],
  id: string,
  before: unknown,
  after: unknown,
) {
  if (t.staff) await writeAudit(t.user.id, action, 'listing_image', id, before, after);
}

/** Owners may manage only their own listing; staff on the admin page may manage any. */
async function loadListing(supabase: Supabase, t: Target) {
  const listing = check(
    await supabase
      .from('listings')
      .select('id, name, owner_user_id')
      .eq('id', t.listingId)
      .maybeSingle(),
  );
  if (!listing) throw new FormError('Listing not found.');
  // The admin branch already passed the moderator check. The owner branch
  // is checked here as well as by RLS: RLS would let a moderator write through
  // the dashboard form too, and that page is meant to be the owner's alone.
  if (!t.staff && listing.owner_user_id !== t.user.id) {
    throw new FormError('You can only change images on your own listing.');
  }
  return listing as { id: string; name: string; owner_user_id: string | null };
}

export async function uploadListingImage(fd: FormData): Promise<ImageResult> {
  return report('upload', async () => {
    const t = await authorise(fd);
    const supabase = await createClient();
    const listing = await loadListing(supabase, t);
    const kind = text(fd, 'kind', 10) as Kind | null;
    if (!kind || !KINDS.includes(kind)) throw new FormError('Choose cover, logo or gallery.');

    const existing = check(
      await supabase
        .from('listing_images')
        .select('id, media_id, sort_order, media(id, path, folder)')
        .eq('listing_id', listing.id)
        .eq('kind', kind)
        .order('sort_order', { ascending: false }),
    ) as unknown as ExistingImage[];
    // Owners get a small gallery; staff can curate a larger one. Either way one
    // listing cannot fill the bucket.
    const maxGallery = t.staff ? STAFF_MAX_GALLERY : OWNER_MAX_GALLERY;
    if (kind === 'gallery' && existing.length >= maxGallery) {
      throw new FormError(`A gallery holds at most ${maxGallery} images. Remove one first.`);
    }

    const image = await readImageUpload(fd, 'file', LISTING_IMAGE_MAX_BYTES);
    const media = await storeListingMedia(supabase, {
      uploaderId: t.user.id,
      listing,
      image,
      alt: text(fd, 'alt', 300) ?? `${listing.name} ${kind === 'gallery' ? 'photo' : kind}`,
    });

    // Cover and logo are single (a partial unique index enforces it). Replacing
    // repoints the existing row at the new media, so there is never a moment with
    // two covers, nor one with none.
    const current = kind === 'gallery' ? undefined : existing[0];
    if (current) {
      const after = check(
        await supabase
          .from('listing_images')
          .update({ media_id: media.id })
          .eq('id', current.id)
          .select('*')
          .single(),
      );
      await discardMedia(supabase, current.media);
      await audit(t, 'update', current.id, current, {
        ...after,
        media,
      });
      return { ok: true, id: current.id, url: mediaUrl(media.path) };
    }

    const { data: row, error: rowError } = await supabase
      .from('listing_images')
      .insert({
        listing_id: listing.id,
        media_id: media.id,
        kind,
        sort_order: kind === 'gallery' ? (existing[0]?.sort_order ?? -1) + 1 : 0,
      })
      .select('*')
      .single();
    if (rowError) {
      await discardMedia(supabase, media);
      throw rowError;
    }
    await audit(t, 'create', row.id, null, { ...row, media });
    return { ok: true, id: row.id as string, url: mediaUrl(media.path) };
  });
}

export async function removeListingImage(fd: FormData): Promise<ImageResult> {
  return report('removal', async () => {
    const t = await authorise(fd);
    const supabase = await createClient();
    const listing = await loadListing(supabase, t);
    const id = uuid(fd, 'id');
    if (!id) throw new FormError('Nothing selected.');

    // Scoped to this listing, so an id from another listing cannot be passed in.
    const before = check(
      await supabase
        .from('listing_images')
        .select('id, listing_id, kind, sort_order, media_id, media(id, path, folder)')
        .eq('id', id)
        .eq('listing_id', listing.id)
        .maybeSingle(),
    ) as unknown as (ExistingImage & { kind: Kind }) | null;
    // Already gone, for example removed in another tab: nothing left to do.
    if (!before) return { ok: true, id, url: '' };

    check(await supabase.from('listing_images').delete().eq('id', id));
    await discardMedia(supabase, before.media);
    await audit(t, 'delete', id, before, null);
    return { ok: true, id, url: '' };
  });
}

type ExistingImage = {
  id: string;
  media_id: string | null;
  sort_order: number;
  media: MediaRef | null;
};
