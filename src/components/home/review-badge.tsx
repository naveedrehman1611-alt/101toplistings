import { Icon } from '@/components/icon';
import type { ReviewSummary } from '@/lib/queries';
import type { HeroStatsContent } from './hero-stats';
import { Stars } from './stars';

/**
 * The card under the stats strip: what people think of this website. The score
 * is ours alone, from approved reviews; Trustpilot's own score may not be shown
 * without a paid plan, so Trustpilot is only linked.
 */
export function ReviewBadge({
  content: c,
  rating,
  trustpilot,
}: {
  content: HeroStatsContent;
  rating: ReviewSummary;
  /** Our Trustpilot page; blank leaves the link out. */
  trustpilot: string;
}) {
  return (
    <div className="container-page flex justify-center pb-7 lg:pb-8">
      <div className="border-outline-variant/60 inline-flex max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-xl border bg-white px-5 py-3 text-center shadow-sm sm:text-left">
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
        {trustpilot && c.badge_trustpilot ? (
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
    </div>
  );
}
