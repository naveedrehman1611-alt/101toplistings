'use client';

import { useMemo, useState } from 'react';
import type { PublicReview } from '@/lib/queries';
import { REVIEW_CRITERIA, aspectValue } from '@/lib/review-criteria';
import type { ListingContent } from '@/lib/content/pages/directory';

type Order = 'newest' | 'highest' | 'lowest';

/** The loaded reviews with their sort menu; sorting happens in the browser. */
export function ReviewList({
  reviews,
  labels: t,
}: {
  /** Newest first, as the page read them. */
  reviews: PublicReview[];
  labels: ListingContent['reviews'];
}) {
  const [order, setOrder] = useState<Order>('newest');
  // Array.sort is stable, so equal ratings stay newest first.
  const sorted = useMemo(
    () =>
      order === 'newest'
        ? reviews
        : [...reviews].sort((a, b) =>
            order === 'highest' ? b.rating - a.rating : a.rating - b.rating,
          ),
    [reviews, order],
  );

  return (
    <>
      {reviews.length > 1 ? (
        <label className="text-secondary mt-6 flex items-center justify-end gap-2 text-sm">
          {t.sort_label}
          <select
            value={order}
            onChange={(e) => setOrder(e.target.value as Order)}
            className="text-on-surface focus:border-primary-container focus:ring-primary-container/20 h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 outline-hidden focus:ring-2"
          >
            <option value="newest">{t.sort_newest}</option>
            <option value="highest">{t.sort_highest}</option>
            <option value="lowest">{t.sort_lowest}</option>
          </select>
        </label>
      ) : null}
      <ul className="mt-4 divide-y divide-[var(--border)] border-t border-[var(--border)]">
        {sorted.map((r) => {
          const rating = Math.min(5, Math.max(0, Math.round(r.rating)));
          const details = REVIEW_CRITERIA.flatMap(({ key, label }) => {
            const v = aspectValue(r, key);
            return v === null ? [] : [`${label} ${v}/5`];
          });
          return (
            <li key={r.id} className="py-5 last:pb-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  role="img"
                  aria-label={`${rating} out of 5 stars`}
                  className="text-rating-star"
                >
                  {'★'.repeat(rating)}
                  <span className="text-ink-400">{'★'.repeat(5 - rating)}</span>
                </span>
                {r.title ? (
                  <h3 className="font-title-md text-title-md text-on-surface min-w-0 wrap-break-word">
                    {r.title}
                  </h3>
                ) : null}
              </div>
              {details.length > 0 ? (
                <p className="font-body-sm text-body-sm text-secondary mt-1">
                  {details.join(' · ')}
                </p>
              ) : null}
              {r.body ? (
                <p className="font-body-md text-body-md mt-2 wrap-break-word whitespace-pre-line">
                  {r.body}
                </p>
              ) : null}
              <p className="font-body-sm text-body-sm text-secondary mt-2">
                {r.author_name ?? t.anonymous} ·{' '}
                <time dateTime={r.created_at}>
                  {new Date(r.created_at).toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    // One zone everywhere, so server and browser print the same day.
                    timeZone: 'UTC',
                  })}
                </time>
              </p>
              {r.reply_body ? (
                <div className="border-primary-container mt-3 border-l-2 pl-3">
                  <p className="font-label-md text-label-md text-on-surface">{t.reply_heading}</p>
                  <p className="font-body-md text-body-md text-on-surface-variant mt-1 wrap-break-word whitespace-pre-line">
                    {r.reply_body}
                  </p>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
