import Image from 'next/image';
import type { ListingDetail, ListingImage, OpeningHour } from '@/lib/queries';
import { Icon } from '@/components/icon';
import { Breadcrumbs, Stars } from '@/components/ui';
import type { ListingContent } from '@/lib/content/pages/directory';
import { ListingActions } from './listing-actions';
import { OpenStatusBadge } from './open-status-badge';
import { websiteLink } from './place';
import { OUTLINE, PRIMARY } from './styles';

/**
 * The full-width cover and the card that overlaps it: name, badges, the
 * at-a-glance facts and the main buttons. Rendered into the ISR-cached page, so
 * it reads nothing per visitor: the saved state and "Open now" are worked out
 * in the browser. Everything is omitted when its data is missing.
 */
export function ListingHero({
  listing,
  trail,
  categoryName,
  place,
  hours,
  timeZone,
  cover,
  logo,
  shareUrl,
  labels,
  statusLabels,
}: {
  listing: ListingDetail;
  trail: { label: string; href?: string }[];
  categoryName: string | null;
  /** "City, Country". */
  place: string | null;
  hours: OpeningHour[];
  timeZone: string | null;
  cover: ListingImage | null;
  logo: ListingImage | null;
  shareUrl: string;
  labels: ListingContent['actions'];
  statusLabels: { open: string; closed: string };
}) {
  const rating = listing.review_count > 0 ? listing.rating_average : null;
  const website = websiteLink(listing.website);

  return (
    <>
      <div className="bg-hero-navy relative h-44 overflow-hidden sm:h-64 lg:h-96">
        {cover ? (
          <Image
            src={cover.url}
            alt={cover.alt ?? listing.name}
            fill
            // The cover is the LCP element on this page, so fetch it first.
            preload
            sizes="100vw"
            className="object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center">
            <Icon name="storefront" size={64} className="text-white/40" />
          </div>
        )}
      </div>

      <div className="container-page relative -mt-14 sm:-mt-20">
        <div className="surface-card flex flex-col gap-6 p-5 shadow-lg sm:p-7 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
            {logo ? (
              <Image
                src={logo.url}
                alt={logo.alt ?? `${listing.name} logo`}
                width={96}
                height={96}
                className="border-border-subtle bg-surface-card size-24 shrink-0 rounded-2xl border object-contain p-1.5"
              />
            ) : null}
            <div className="min-w-0">
              <div className="[&>nav]:mb-0">
                <Breadcrumbs trail={trail} />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
                <h1 className="font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-surface min-w-0 wrap-break-word">
                  {listing.name}
                </h1>
                {listing.is_featured ? (
                  <span className="bg-badge-gold font-badge text-badge text-on-secondary-fixed inline-flex items-center gap-1 rounded-full px-3 py-1 tracking-wider uppercase shadow-xs">
                    <Icon name="star" size={14} />
                    {labels.featured}
                  </span>
                ) : null}
                {listing.verification === 'verified' ? (
                  <span className="bg-verified-teal font-badge text-badge inline-flex items-center gap-1 rounded-full px-3 py-1 tracking-wider text-white uppercase shadow-xs">
                    <Icon name="verified" size={14} />
                    {labels.verified}
                  </span>
                ) : null}
              </div>
              {listing.tagline ? (
                <p className="font-body-md text-body-md text-on-surface-variant mt-1 wrap-break-word">
                  {listing.tagline}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
                {categoryName ? (
                  <span className="font-label-md text-label-md text-primary-container font-semibold">
                    {categoryName}
                  </span>
                ) : null}
                {place ? (
                  <span className="font-body-sm text-body-sm text-secondary inline-flex items-center gap-1">
                    <Icon name="location_on" size={16} />
                    {place}
                  </span>
                ) : null}
                {rating !== null ? (
                  <a href="#reviews" className="rounded-sm hover:underline">
                    <span className="sr-only">
                      Rated {rating.toFixed(1)} out of 5 from {listing.review_count}{' '}
                      {listing.review_count === 1 ? 'review' : 'reviews'}
                    </span>
                    <span aria-hidden>
                      <Stars value={rating} count={listing.review_count} />
                    </span>
                  </a>
                ) : null}
                {timeZone ? (
                  <OpenStatusBadge hours={hours} timeZone={timeZone} labels={statusLabels} />
                ) : null}
              </div>
            </div>
          </div>

          <div className="lg:max-w-60 xl:max-w-none">
            <ListingActions
              listingId={listing.id}
              slug={listing.slug}
              name={listing.name}
              shareUrl={shareUrl}
              labels={labels}
            >
              <a href="#contact-author" className={PRIMARY}>
                {labels.contact}
              </a>
              {website ? (
                <a
                  href={website.href}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className={OUTLINE}
                >
                  {labels.website}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : null}
            </ListingActions>
          </div>
        </div>
      </div>
    </>
  );
}
