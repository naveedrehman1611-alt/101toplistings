'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { saveOwnListing } from '@/lib/listing-actions';
import { OWNER_MAX_GALLERY } from '@/lib/listing-image-limits';
import type { ListingFormOptions, ListingToEdit } from '@/lib/listing-options';
import { Icon } from '@/components/icon';
import { usePhotos } from './photos';
import { ListingSections } from './sections';
import type { SiteReviewStep } from '@/lib/listing-rules';
import { SiteReviewFields } from './site-review';
import { ErrorsContext, Field } from './ui';
import { sendEvent } from '@/lib/analytics';
import { useListingSave } from './use-save';

type FormProps = {
  /** The listing's id; a new listing gets one from the page, so it can only be made once. */
  id: string;
  value?: ListingToEdit;
  options: ListingFormOptions;
  /** Show the review of this website above the submit button. */
  askReview?: SiteReviewStep | null;
};

/**
 * A business owner's listing form. A new listing, a draft and a rejected one
 * are sent for review; one that is live or in review is simply saved.
 *
 * The id and the "sent" screen are kept out here: the page may render again
 * while the form is saving (a renewed sign-in does that), and must then neither
 * hand a new listing a second id nor bring the form back.
 */
export function OwnerListingForm({
  formKey,
  notice,
  ...props
}: FormProps & {
  formKey?: string;
  /** What to do with the form below; gone once the listing is sent. */
  notice?: ReactNode;
}) {
  const [id] = useState(props.id);
  /** The business that was just sent: the form is gone, so it cannot be sent again. */
  const [sent, setSent] = useState<string | null>(null);
  if (sent !== null) return <ListingSent name={sent} />;
  return (
    <>
      {notice}
      <OwnerForm key={formKey} {...props} id={id} onSent={setSent} />
    </>
  );
}

function OwnerForm({
  id,
  value,
  options,
  askReview = null,
  onSent,
}: FormProps & { onSent: (name: string) => void }) {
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
  const { save, busy, errors, message, duplicate, clearError, listingId } = useListingSave({
    id,
    exists: !!value,
    action: saveOwnListing,
    photos,
    categories: options.categories,
    root: formRef,
    editPath,
  });

  const lastIntent = useRef<'draft' | 'submit'>('submit');

  async function send(intent: 'draft' | 'submit', anotherBranch = false) {
    if (!formRef.current) return;
    lastIntent.current = intent;
    const done = await save(formRef.current, {
      intent,
      complete: intent === 'submit',
      terms: review,
      siteReview: askReview,
      anotherBranch,
    });
    if (!done) return;
    if (review && intent === 'submit') {
      const name = new FormData(formRef.current).get('name');
      if (draft) sendEvent('listing_submitted');
      onSent(typeof name === 'string' ? name.trim() : '');
      return;
    }
    router.push(`${review ? '/dashboard' : editPath}?ok=${encodeURIComponent(done.message)}`);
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
          {duplicate ? (
            <div
              role="alert"
              className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
            >
              <p className="font-semibold">{duplicate.error}</p>
              <p className="mt-1">
                {duplicate.name} is already in your listings, in the same city. Open it to change
                it, or send this one if it is a different branch.
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                <Link
                  href={`/dashboard/listings/${duplicate.id}`}
                  className="inline-flex h-10 items-center rounded-lg bg-amber-900 px-4 font-semibold text-white hover:bg-amber-950"
                >
                  Open that listing
                </Link>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => void send(lastIntent.current, true)}
                  className="h-10 rounded-lg border border-amber-900/40 bg-white px-4 font-semibold hover:bg-amber-100 disabled:opacity-60"
                >
                  This is another branch
                </button>
              </div>
            </div>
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

/** Takes the place of the form once a listing is on its way to our team. */
function ListingSent({ name }: { name: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section className="surface-card flex flex-col items-center px-5 py-12 text-center sm:py-16">
      <span className="bg-primary-container flex size-16 items-center justify-center rounded-full text-white">
        <Icon name="check_circle" size={40} />
      </span>
      <h2
        ref={heading}
        tabIndex={-1}
        className="font-headline-md text-headline-md mt-6 max-w-lg outline-hidden"
      >
        Your listing has been sent. Please wait for approval.
      </h2>
      {name ? <p className="mt-3 text-lg font-semibold wrap-anywhere">{name}</p> : null}
      <p className="mt-2 max-w-md text-sm text-[var(--text-muted)]">
        Our team checks every listing. We will email you as soon as it is live.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link
          href="/dashboard"
          className="bg-primary-container hover:bg-primary focus-visible:ring-primary-container inline-flex h-11 items-center justify-center rounded-lg px-5 font-semibold text-white focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden"
        >
          Go to my listings
        </Link>
        {/* A full load: a new form needs an id of its own from the server. */}
        <button
          type="button"
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          onClick={() => window.location.assign('/dashboard/listings/new')}
          className="focus-visible:ring-primary-container inline-flex h-11 items-center justify-center rounded-lg border border-[var(--border)] px-5 font-semibold hover:bg-[var(--surface-2)] focus-visible:ring-2 focus-visible:outline-hidden"
        >
          Add another business
        </button>
      </div>
    </section>
  );
}
