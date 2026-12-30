import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase-server';
import { requireUser } from '@/lib/auth';
import { siteReviewStep } from '@/lib/site-reviews';
import { getListingFormOptions, getListingToEdit } from '@/lib/listing-options';
import { OwnerListingForm } from '@/components/listing-form/owner-form';
import { Notice } from '@/components/admin-ui';

export const metadata = { title: 'Edit your business' };

export default async function EditOwnListing({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/dashboard/listings/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [value, options] = await Promise.all([
    getListingToEdit(supabase, id),
    getListingFormOptions(),
  ]);
  // Checked here as well as by RLS: staff can read every listing through RLS,
  // but this page is only ever the owner's own.
  if (!value || value.listing.owner_user_id !== user.id) notFound();
  const l = value.listing;
  const askReview = l.status === 'draft' ? await siteReviewStep(supabase, user.id) : null;

  return (
    <div className="max-w-4xl">
      <p className="text-sm">
        <Link href="/dashboard" className="text-brand-700 hover:underline">
          ← My listings
        </Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold">{l.name}</h1>
      <Notice ok={sp.ok} error={sp.error} />
      {l.status === 'rejected' ? (
        <div
          role="note"
          className="mt-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <p className="font-medium">This listing was not approved.</p>
          {l.rejection_note ? <p className="mt-1">Reason: {l.rejection_note}</p> : null}
          <p className="mt-1">
            Fix the details below and press “Save and resubmit”. It goes straight back into review.
          </p>
        </div>
      ) : null}
      {l.status === 'draft' ? (
        <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          This is a draft. Finish it and press “Submit for review” when you are ready.
        </p>
      ) : null}
      <div className="mt-6">
        <OwnerListingForm
          // A fresh form after each save, so it starts from what was stored.
          formKey={JSON.stringify(value)}
          id={l.id}
          value={value}
          options={options}
          askReview={askReview}
        />
      </div>
    </div>
  );
}
