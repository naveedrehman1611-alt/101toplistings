import Link from 'next/link';
import { Icon } from '@/components/icon';
import type { ReviewSummary } from '@/lib/queries';
import type { HeroStatsContent } from './hero-stats';
import { Stars } from './stars';

export type ReviewPlaces = { trustpilot: string; inListingForm: boolean };

const CARD =
  'border-outline-variant/60 inline-flex max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-xl border bg-white px-5 py-3 text-center shadow-sm sm:text-left';

/**
 * The card under the stats strip: what people think of this website. The score
 * is ours alone, from approved reviews; Trustpilot's own score may not be shown
 * without a paid plan, so Trustpilot is only linked. With no review yet the
 * card invites one, and it is left out when there is nowhere to give it.
 */
export function ReviewBadge({
  content: c,
  rating,
  places: { trustpilot, inListingForm },
}: {
  content: HeroStatsContent;
  rating: ReviewSummary | null;
  places: ReviewPlaces;
}) {
  if (!rating && !trustpilot && !inListingForm) return null;

  const invite = (title: string, note: string, external: boolean) => (
    <>
      <Stars average={0} />
      <span>
        <span className="text-brand-700 block font-semibold">{title}</span>
        <span className="text-secondary block text-sm">{note}</span>
      </span>
      {external ? (
        <>
          <Icon name="open_in_new" size={18} className="text-secondary" />
          <span className="sr-only">(opens in a new tab)</span>
        </>
      ) : null}
    </>
  );

  return (
    <div className="container-page flex justify-center pb-7 lg:pb-8">
      {rating ? (
        <div className={CARD}>
          <span aria-hidden className="font-display text-on-surface text-3xl font-extrabold">
            {rating.average.toFixed(1)}
          </span>
          <span>
            <Stars average={Math.min(rating.average, 5)} />
            <span className="sr-only">{rating.average.toFixed(1)} out of 5 from </span>
            <span className="text-secondary block text-sm">
              <strong className="text-on-surface">
                {rating.count.toLocaleString('en-US')} {rating.count === 1 ? 'review' : 'reviews'}
              </strong>{' '}
              {c.badge_reviews}
            </span>
          </span>
          {trustpilot ? (
            <a
              href={trustpilot}
              target="_blank"
              rel="noopener"
              className="text-brand-700 inline-flex items-center gap-1 text-sm font-semibold hover:underline"
            >
              {c.badge_trustpilot}
              <Icon name="open_in_new" size={16} />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          ) : null}
        </div>
      ) : trustpilot ? (
        <a
          href={trustpilot}
          target="_blank"
          rel="noopener"
          className={`${CARD} transition-shadow hover:shadow-md`}
        >
          {invite(c.badge_trustpilot, c.badge_trustpilot_note, true)}
        </a>
      ) : (
        <Link
          href="/dashboard/listings/new"
          className={`${CARD} transition-shadow hover:shadow-md`}
        >
          {invite(c.badge_first, c.badge_first_note, false)}
        </Link>
      )}
    </div>
  );
}
