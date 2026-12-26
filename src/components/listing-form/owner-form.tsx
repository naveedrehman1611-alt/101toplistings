'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { saveOwnListing } from '@/lib/listing-actions';
import { OWNER_MAX_GALLERY } from '@/lib/listing-image-limits';
import type { ListingFormOptions, ListingToEdit } from '@/lib/listing-options';
import { usePhotos } from './photos';
import { ListingSections } from './sections';
import type { SiteReviewStep } from '@/lib/listing-rules';
import { SiteReviewFields } from './site-review';
import { ErrorsContext, Field } from './ui';
import { useListingSave } from './use-save';

/**
 * A business owner's listing form. A new listing, a draft and a rejected one
 * are sent for review; one that is live or in review is simply saved.
 */
export function OwnerListingForm({
  id,
  value,
  options,
  askReview = null,
}: {
  /** The listing's id; a new listing gets one from the page, so it can only be made once. */
  id: string;
  value?: ListingToEdit;
  options: ListingFormOptions;
  /** Show the review of this website above the submit button. */
  askReview?: SiteReviewStep | null;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const photos = usePhotos({
    initial: value?.images ?? [],
    staff: false,
    maxGallery: OWNER_MAX_GALLERY,
  });
  const status = value?.listing.status ?? 'draft';
  const draft = status === 'draft';
  const review = draft || status === 'rejected';
  const editPath = `/dashboard/listings/${id}`;
  const { save, busy, errors, message, clearError, listingId } = useListingSave({
    id,
    exists: !!value,
    action: saveOwnListing,
    photos,
    categories: options.categories,
    root: formRef,
    editPath,
  });

  async function send(intent: 'draft' | 'submit') {
    if (!formRef.current) return;
    const done = await save(formRef.current, {
      intent,
      complete: intent === 'submit',
      terms: review,
      siteReview: askReview,
    });
    if (!done) return;
    const ok = `ok=${encodeURIComponent(done.message)}`;
    // ?submitted=1 lets the dashboard send GA4's listing_submitted once.
    if (review)
      router.push(`/dashboard?${intent === 'submit' && draft ? 'submitted=1&' : ''}${ok}`);
    else router.push(`${editPath}?${ok}`);
    router.refresh();
  }

  return (
    <ErrorsContext value={errors}>
      <form
        ref={formRef}
        noValidate
        onInput={(e) => clearError(e.target)}
        onSubmit={(e) => {
          e.preventDefault();
          void send('submit');
        }}
        className="space-y-6"
      >
        <noscript>
          <p className="border-error/30 bg-error-container/40 rounded-lg border px-4 py-3 text-sm">
            This form needs JavaScript. Turn it on in your browser, or contact us and we will add
            your business for you.
          </p>
        </noscript>
        <p className="text-sm text-[var(--text-muted)]">
          Fields marked <span className="text-error">*</span> are required.
        </p>
        <ListingSections
          value={value}
          options={options}
          photos={photos}
          listingId={listingId}
          staff={false}
        />
        {askReview ? <SiteReviewFields number={7} required={askReview === 'required'} /> : null}

        <div className="surface-card space-y-4 p-4 sm:p-5">
          {review ? (
            <Field name="terms" label="Terms" required group>
              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  name="terms"
                  className="accent-primary-container mt-0.5 size-4 shrink-0"
                />
                <span>
                  I may list this business, the details are correct, and I agree to the{' '}
                  <Link
                    href="/terms"
                    target="_blank"
                    className="text-brand-700 underline"
                    rel="noopener"
                  >
                    terms
                  </Link>
                  .
                </span>
              </label>
            </Field>
          ) : null}
          {message ? (
            <p
              role="alert"
              className="border-error/30 bg-error-container/40 text-on-error-container rounded-lg border px-4 py-3 text-sm"
            >
              {message}
            </p>
          ) : null}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={!!busy}
              className="bg-primary-container font-label-md text-label-md text-on-primary hover:bg-primary focus-visible:ring-primary-container h-11 rounded-lg px-5 shadow-xs transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden disabled:opacity-60"
            >
              {draft ? 'Submit for review' : review ? 'Save and resubmit' : 'Save changes'}
            </button>
            {draft ? (
              <button
                type="button"
                disabled={!!busy}
                onClick={() => void send('draft')}
                className="font-label-md text-label-md h-11 rounded-lg border border-[var(--border)] px-5 hover:bg-[var(--surface-2)] disabled:opacity-60"
              >
                Save draft
              </button>
            ) : null}
            <p role="status" className="m-0 text-sm text-[var(--text-muted)] empty:hidden">
              {busy}
            </p>
          </div>
          {draft ? (
            <p className="text-xs text-[var(--text-muted)]">
              Not finished? Save a draft and continue later. We only see your listing after you
              submit it.
            </p>
          ) : null}
        </div>
      </form>
    </ErrorsContext>
  );
}
