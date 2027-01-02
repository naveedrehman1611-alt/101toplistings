import { Icon } from '@/components/icon';
import type { ListingDetail } from '@/lib/queries';
import type { ListingContent } from '@/lib/content/pages/directory';
import { coordinates, fullAddress } from './place';
import { BOX, BOX_HEADING, OUTLINE } from './styles';

const newTab = <span className="sr-only"> (opens in a new tab)</span>;

/** Map (only with real coordinates), address and the way there. */
export function ListingLocation({
  listing,
  cityName,
  place,
  directions,
  labels,
}: {
  listing: ListingDetail;
  cityName: string | null;
  /** "City, Country", shown when there is no street address. */
  place: string | null;
  directions: string | null;
  labels: ListingContent['information'];
}) {
  const at = coordinates(listing.latitude, listing.longitude);
  const address = fullAddress(listing.address, cityName) ?? place;
  if (!at && !address) return null;

  const lat = at?.lat.toFixed(6);
  const lng = at?.lng.toFixed(6);
  const bbox = at
    ? [at.lng - 0.006, at.lat - 0.004, at.lng + 0.006, at.lat + 0.004]
        .map((n) => n.toFixed(6))
        .join(',')
    : '';

  return (
    <section id="location" className={BOX}>
      <h2 className={BOX_HEADING}>{labels.location_heading}</h2>
      {at ? (
        <iframe
          title={`Map showing ${listing.name}`}
          src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="border-border-subtle mt-4 aspect-[4/3] w-full rounded-xl border sm:aspect-[2/1]"
        />
      ) : null}
      {address ? (
        <p className="font-body-md text-body-md text-on-surface-variant mt-4 flex items-start gap-2 wrap-break-word">
          <Icon name="location_on" size={20} className="text-primary-container mt-0.5" />
          <span className="min-w-0">{address}</span>
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        {directions ? (
          <a href={directions} target="_blank" rel="noopener noreferrer" className={OUTLINE}>
            <Icon name="near_me" size={18} />
            {labels.directions}
            {newTab}
          </a>
        ) : null}
        {at ? (
          <a
            href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-label-md text-label-md text-primary-container hover:underline"
          >
            {labels.larger_map}
            {newTab}
          </a>
        ) : null}
      </div>
    </section>
  );
}
