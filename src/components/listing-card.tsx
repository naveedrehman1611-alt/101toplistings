import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ListingCard as Card, ListingHighlight } from '@/lib/queries';
import { Icon } from './icon';
import { Distance } from './ui';

/** The card's own words; Admin → Content → Directory: filters, results and cards. */
export type ListingCardLabels = { verified: string; view_profile: string; website?: string };

const LABELS: ListingCardLabels = {
  verified: 'Verified Business',
  view_profile: 'View Profile',
  website: 'Website',
};

/**
 * The Stitch "featured" listing card. `featured` is the home page's
 * top-rated card (tall image, description); `compact` is the same card for
 * result grids. Every badge and contact line renders only from real data: no
 * rating without reviews, no "verified" without a verified listing, and no
 * logo box or website link for a business that has not given one.
 *
 * The whole card is clickable without nesting links: the name's link is
 * stretched over the card with a pseudo-element, and the website and profile
 * links sit above it (relative z-10).
 */
export function ListingCard({
  listing,
  cityName,
  countryName,
  categoryName,
  logoUrl,
  website,
  highlight,
  status,
  variant = 'compact',
  labels = LABELS,
}: {
  listing: Card;
  cityName?: string;
  /** Shown after the city; ignored without one. */
  countryName?: string;
  categoryName?: string;
  logoUrl?: string | null;
  /** The business's own site. Anything that is not an http(s) link is left out. */
  website?: string | null;
  highlight?: ListingHighlight;
  /** Extra badge in the top-left corner, e.g. the listing page's live open/closed status. */
  status?: ReactNode;
  variant?: 'featured' | 'compact';
  labels?: ListingCardLabels;
}) {
  const featured = variant === 'featured';
  const href = `/listing/${listing.slug}`;
  const rating = listing.rating_average;
  const rated = rating !== null && rating !== undefined && listing.review_count > 0;
  const ratingText = rated ? Number(rating).toFixed(1) : '';
  const reviewText = listing.review_count.toLocaleString('en-US');
  const km = listing.distance_km;
  const showDistance = !featured && km !== null && !Number.isNaN(km);
  const phone = highlight?.phone?.trim();
  const site = website && /^https?:\/\//i.test(website) ? website : null;
  const place = [cityName, cityName ? countryName : undefined].filter(Boolean).join(', ');

  return (
    <article className="group bg-surface-card relative flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] shadow-sm transition-all duration-300 hover:shadow-xl">
      <div
        className={`bg-surface-container-low relative overflow-hidden ${featured ? 'h-56' : 'h-40'}`}
      >
        {/* Described for image search: name, category and city. */}
        {listing.cover_url ? (
          <Image
            src={listing.cover_url}
            alt={[listing.name, categoryName, cityName ? `in ${cityName}` : '']
              .filter(Boolean)
              .join(' – ')
              .replace(' – in ', ' in ')}
            fill
            sizes={
              featured
                ? '(min-width: 1280px) 24rem, (min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw'
                : '(min-width: 1280px) 18rem, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw'
            }
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="bg-hero-navy flex size-full items-center justify-center transition-transform duration-500 group-hover:scale-105">
            <Icon name="storefront" size={48} className="text-white/60" />
          </div>
        )}
        {listing.is_featured || highlight?.verified || status ? (
          <div className="absolute top-4 left-4 flex flex-wrap gap-2 pr-24">
            {listing.is_featured ? (
              <span className="bg-badge-gold font-badge text-badge text-on-secondary-fixed inline-flex items-center gap-1 rounded-full px-3 py-1 tracking-wider uppercase shadow-xs">
                <Icon name="star" size={14} />
                <span>Featured</span>
              </span>
            ) : null}
            {status}
            {highlight?.verified ? (
              <span className="bg-verified-teal font-badge text-badge inline-flex items-center gap-1 rounded-full px-3 py-1 tracking-wider text-white uppercase shadow-xs">
                <Icon name="verified" size={14} />
                <span>{labels.verified}</span>
              </span>
            ) : null}
          </div>
        ) : null}
        {rated ? (
          <div className="absolute top-4 right-4">
            <span className="bg-badge-gold font-badge text-badge text-on-secondary-fixed inline-flex items-center gap-1 rounded-full px-2.5 py-1 shadow-xs">
              <Icon name="star" size={14} />
              <span aria-hidden>
                {ratingText} ({reviewText})
              </span>
              <span className="sr-only">
                Rated {ratingText} out of 5 from {reviewText}{' '}
                {listing.review_count === 1 ? 'review' : 'reviews'}
              </span>
            </span>
          </div>
        ) : null}
      </div>

      <div className={`flex flex-1 flex-col ${featured ? 'px-6 pb-5' : 'px-5 pb-4'}`}>
        {logoUrl ? (
          <div
            className={`bg-surface-card relative overflow-hidden border border-[var(--border)] shadow-sm ${
              featured ? '-mt-10 size-16 rounded-2xl' : '-mt-8 size-14 rounded-xl'
            }`}
          >
            <Image
              src={logoUrl}
              alt={`${listing.name} logo`}
              fill
              sizes="64px"
              className="object-contain p-1.5"
            />
          </div>
        ) : null}
        <div className={logoUrl ? 'pt-3' : 'pt-5'}>
          {categoryName ? (
            <p className="font-label-sm text-label-sm text-primary-container font-semibold tracking-wide wrap-break-word uppercase">
              {categoryName}
            </p>
          ) : null}
          <h3 className="font-headline-sm text-headline-sm text-on-surface group-hover:text-primary-container mt-1 wrap-break-word transition-colors">
            <Link
              href={href}
              className="focus-visible:after:ring-primary-container outline-hidden after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-inset"
            >
              {listing.name}
            </Link>
          </h3>
          {place ? (
            <p className="font-body-sm text-body-sm text-secondary mt-1.5 flex items-start gap-1">
              <Icon name="location_on" size={16} className="mt-0.5 shrink-0" />
              <span className="min-w-0 wrap-break-word">{place}</span>
            </p>
          ) : null}
          {highlight?.description ? (
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-3 line-clamp-2 wrap-break-word">
              {highlight.description}
            </p>
          ) : null}
          {phone && !featured ? <Phone value={phone} className="mt-3" /> : null}
          {showDistance ? (
            <p className="text-secondary mt-2 flex items-center gap-1">
              <Icon name="near_me" size={16} />
              <Distance km={km} />
            </p>
          ) : null}
        </div>
      </div>

      <div
        className={`flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-[var(--border)] ${
          featured ? 'px-6 py-4' : 'px-5 py-3'
        }`}
      >
        {phone && featured ? <Phone value={phone} /> : null}
        {site ? (
          <a
            href={site}
            target="_blank"
            rel="noopener noreferrer nofollow"
            aria-label={`${labels.website ?? LABELS.website}: ${listing.name} (opens in a new tab)`}
            className="font-label-md text-label-md text-on-surface-variant hover:text-primary-container focus-visible:ring-primary-container relative z-10 inline-flex items-center gap-1.5 rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-hidden"
          >
            <Icon name="language" size={18} />
            <span>{labels.website ?? LABELS.website}</span>
          </a>
        ) : null}
        <Link
          href={href}
          aria-label={`${labels.view_profile}: ${listing.name}`}
          className="font-label-sm text-label-sm text-on-surface hover:border-primary-container hover:text-primary-container focus-visible:ring-primary-container relative z-10 ml-auto inline-flex h-9 shrink-0 items-center rounded-lg border border-[var(--border)] px-3.5 font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden"
        >
          {labels.view_profile}
        </Link>
      </div>
    </article>
  );
}

function Phone({ value, className = '' }: { value: string; className?: string }) {
  return (
    <p className={`flex items-center gap-1.5 ${className}`}>
      <Icon name="call" size={18} className="text-primary-container shrink-0" />
      <span className="font-label-md text-label-md text-on-surface font-semibold whitespace-nowrap">
        <span className="sr-only">Phone: </span>
        {value}
      </span>
    </p>
  );
}
