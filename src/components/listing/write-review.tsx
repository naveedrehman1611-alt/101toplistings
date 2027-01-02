'use client';

import { useId, useState, type ReactNode } from 'react';
import type { ListingContent } from '@/lib/content/pages/directory';
import { ReviewForm } from './review-form';
import { BOX_HEADING, PRIMARY } from './styles';

/**
 * The reviews heading with its button, and the form that button opens. Without
 * JavaScript the button is a link to the listing's own review page.
 */
export function WriteReview({
  listingId,
  slug,
  heading,
  button,
  formLabels,
  children,
}: {
  listingId: string;
  slug: string;
  heading: string;
  button: string;
  formLabels: ListingContent['review_form'];
  /** The rating summary, between the heading and the form. */
  children?: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={BOX_HEADING}>{heading}</h2>
        <a
          href={`/listing/${slug}/review`}
          role="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={(e) => {
            e.preventDefault();
            setOpen((v) => !v);
          }}
          onKeyDown={(e) => {
            if (e.key !== ' ') return;
            e.preventDefault();
            setOpen((v) => !v);
          }}
          className={PRIMARY}
        >
          {button}
        </a>
      </div>
      {children}
      {/* Kept while closed, so nothing typed is lost. */}
      <div id={id} hidden={!open} className="mt-6 border-t border-[var(--border)] pt-6">
        <ReviewForm listingId={listingId} slug={slug} labels={formLabels} />
      </div>
    </>
  );
}
