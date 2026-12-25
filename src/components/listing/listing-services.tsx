import { Icon, isIconName } from '@/components/icon';
import type { ListingAmenity } from '@/lib/queries';
import type { ListingContent } from '@/lib/content/pages/directory';
import { BOX, BOX_HEADING, PILL } from './styles';

/** What the business offers. Hidden when it has listed neither services nor amenities. */
export function ListingServices({
  services,
  amenities,
  labels,
}: {
  services: string[];
  amenities: ListingAmenity[];
  labels: ListingContent['services'];
}) {
  if (services.length === 0 && amenities.length === 0) return null;
  const both = services.length > 0 && amenities.length > 0;

  return (
    <section id="services" className={BOX}>
      <h2 className={BOX_HEADING}>
        {both ? labels.heading : services.length > 0 ? labels.services : labels.amenities}
      </h2>
      {services.length > 0 ? (
        <>
          {both ? <Subheading>{labels.services}</Subheading> : null}
          <ul className="mt-3 flex flex-wrap gap-2">
            {services.map((s) => (
              <li key={s} className={`${PILL} max-w-full wrap-anywhere`}>
                {s}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {amenities.length > 0 ? (
        <>
          {both ? <Subheading>{labels.amenities}</Subheading> : null}
          <ul className="mt-3 flex flex-wrap gap-2">
            {amenities.map((a) => (
              <li key={a.id} className={PILL}>
                <Icon
                  name={isIconName(a.icon) ? a.icon : 'check_circle'}
                  size={16}
                  className="text-primary-container"
                />
                {a.name}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

function Subheading({ children }: { children: string }) {
  return (
    <h3 className="font-label-md text-label-md text-secondary mt-4 font-semibold">{children}</h3>
  );
}
