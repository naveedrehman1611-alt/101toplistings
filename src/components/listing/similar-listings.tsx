import Link from 'next/link';
import type { SimilarListing } from '@/lib/queries';
import { Carousel } from '@/components/home/carousel';
import { ListingCard, type ListingCardLabels } from '@/components/listing-card';
import type { ListingContent } from '@/lib/content/pages/directory';
import { OpenStatusBadge } from './open-status-badge';

/**
 * "Similar businesses" under a listing: the site's standard card in a slider,
 * plus the live open/closed badge when the listing has hours. Hidden when there
 * is nothing similar.
 */
export function SimilarListings({
  listings,
  cityNames,
  countryNames,
  timeZones,
  categories,
  viewAllHref,
  labels,
  cardLabels,
  statusLabels,
}: {
  listings: SimilarListing[];
  cityNames: Map<string, string>;
  countryNames: Map<string, string>;
  timeZones: Map<string, string>;
  categories: Map<string, { name: string; slug: string }>;
  viewAllHref: string;
  labels: ListingContent['similar'];
  cardLabels: ListingCardLabels;
  statusLabels: { open: string; closed: string };
}) {
  if (listings.length === 0) return null;

  return (
    <section className="mt-14">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-headline-md text-headline-md text-on-surface">{labels.heading}</h2>
        <Link
          href={viewAllHref}
          className="font-label-md text-label-md text-primary-container font-semibold hover:underline"
        >
          {labels.view_all} <span aria-hidden>→</span>
        </Link>
      </div>
      <Carousel
        label={labels.heading}
        className="mt-6"
        slideClassName="flex py-1 basis-full sm:basis-1/2 lg:basis-1/3 [&>article]:w-full"
      >
        {listings.map((l) => {
          const zone = l.city_id ? timeZones.get(l.city_id) : undefined;
          return (
            <ListingCard
              key={l.id}
              listing={l}
              cityName={l.city_id ? cityNames.get(l.city_id) : undefined}
              countryName={l.city_id ? countryNames.get(l.city_id) : undefined}
              categoryName={l.category_id ? categories.get(l.category_id)?.name : undefined}
              logoUrl={l.logo_url}
              website={l.website}
              highlight={{
                description: l.description,
                phone: l.phone_primary,
                verified: l.verification === 'verified',
                website: l.website,
              }}
              status={
                l.hours.length > 0 && zone ? (
                  <OpenStatusBadge hours={l.hours} timeZone={zone} labels={statusLabels} />
                ) : undefined
              }
              labels={cardLabels}
            />
          );
        })}
      </Carousel>
    </section>
  );
}
