import { fill } from '@/components/browse/fill';
import type { ListingContent } from '@/lib/content/pages/directory';
import type { ListingDetail, PublicReview, ReviewBreakdown } from '@/lib/queries';
import { REVIEW_CRITERIA, aspectValue } from '@/lib/review-criteria';
import { ReviewList } from './review-list';
import { BOX, PILL } from './styles';
import { WriteReview } from './write-review';

type ReviewedListing = Pick<
  ListingDetail,
  'id' | 'slug' | 'name' | 'rating_average' | 'review_count'
>;

/**
 * The reviews box: summary, star counts, approved reviews and the form.
 * Rendered into the statically cached page, so it reads nothing about the
 * visitor — the form's action checks who is signed in.
 */
export function ListingReviews({
  listing,
  reviews,
  breakdown,
  labels: t,
  formLabels,
}: {
  listing: ReviewedListing;
  reviews: PublicReview[];
  breakdown: ReviewBreakdown;
  labels: ListingContent['reviews'];
  formLabels: ListingContent['review_form'];
}) {
  // Only 50 reviews are loaded; the stored count covers them all.
  const total = Math.max(listing.review_count, reviews.length);
  const average = listing.review_count > 0 ? listing.rating_average : null;
  const counted = breakdown.reduce((sum, n) => sum + n, 0);
  const aspects = REVIEW_CRITERIA.flatMap(({ key, label }) => {
    const values = reviews.map((r) => aspectValue(r, key)).filter((v) => v !== null);
    if (values.length === 0) return [];
    return [{ key, label, average: values.reduce((sum, v) => sum + v, 0) / values.length }];
  });

  return (
    <section id="reviews" className={BOX}>
      <WriteReview
        listingId={listing.id}
        slug={listing.slug}
        heading={t.heading}
        button={t.write}
        formLabels={formLabels}
      >
        {average !== null ? (
          <div className="mt-5 flex flex-col gap-6 sm:flex-row sm:items-center">
            <div className="shrink-0 rounded-xl bg-[var(--surface-2)] px-8 py-4 text-center">
              <p className="font-headline-lg text-headline-lg text-on-surface">
                {average.toFixed(1)}
                <span className="sr-only"> out of 5</span>
              </p>
              <Rating value={average} />
              <p className="font-body-sm text-body-sm text-secondary mt-1">
                {fill(total === 1 ? t.count_one : t.count_many, { count: total })}
              </p>
            </div>
            {counted > 0 ? (
              <dl className="min-w-0 flex-1 space-y-1.5">
                {[5, 4, 3, 2, 1].map((stars) => {
                  const n = breakdown[stars - 1];
                  return (
                    <div key={stars} className="font-body-sm text-body-sm flex items-center gap-3">
                      <dt className="w-10 shrink-0">{fill(t.stars, { stars })}</dt>
                      <dd className="flex flex-1 items-center gap-3">
                        <span
                          aria-hidden
                          className="bg-surface-container h-2 flex-1 overflow-hidden rounded-full"
                        >
                          <span
                            className="bg-badge-gold block h-full rounded-full"
                            style={{ width: `${(n / counted) * 100}%` }}
                          />
                        </span>
                        <span className="w-6 shrink-0 text-right tabular-nums">{n}</span>
                      </dd>
                    </div>
                  );
                })}
              </dl>
            ) : null}
          </div>
        ) : null}
        {aspects.length > 0 ? (
          <ul className="mt-5 flex flex-wrap gap-2">
            {aspects.map((a) => (
              <li key={a.key} className={PILL}>
                {a.label}
                <strong className="tabular-nums">{a.average.toFixed(1)}</strong>
              </li>
            ))}
          </ul>
        ) : null}
        {reviews.length === 0 ? (
          <div className="mt-4">
            <p className="font-title-md text-title-md text-on-surface">{t.none}</p>
            <p className="font-body-md text-body-md text-secondary mt-1 wrap-break-word">
              {fill(t.first_heading, { name: listing.name })}
            </p>
          </div>
        ) : null}
      </WriteReview>

      {total > reviews.length && reviews.length > 0 ? (
        <p className="font-body-sm text-body-sm text-secondary mt-5">
          {fill(t.showing_recent, { count: reviews.length })}
        </p>
      ) : null}
      {reviews.length > 0 ? <ReviewList reviews={reviews} labels={t} /> : null}
    </section>
  );
}

/** Five stars filled to the average, e.g. four and a half for 4.5. */
function Rating({ value }: { value: number }) {
  return (
    <span aria-hidden className="text-ink-300 relative inline-block leading-none tracking-wide">
      ★★★★★
      <span
        className="text-rating-star absolute inset-y-0 left-0 overflow-hidden whitespace-nowrap"
        style={{ width: `${(value / 5) * 100}%` }}
      >
        ★★★★★
      </span>
    </span>
  );
}
