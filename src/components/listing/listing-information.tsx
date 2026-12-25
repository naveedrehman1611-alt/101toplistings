import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import type { ListingDetail } from '@/lib/queries';
import type { ListingContent } from '@/lib/content/pages/directory';
import { fullAddress, socialLinks, websiteLink } from './place';

const pinIcon = <Icon name="location_on" size={18} />;
const phoneIcon = <Icon name="call" size={18} />;
const mailIcon = <Icon name="mail" size={18} />;
const globeIcon = <Icon name="language" size={18} />;
const shareIcon = <Icon name="hub" size={18} />;
const chatIcon = <Icon name="chat" size={18} />;

const newTab = <span className="sr-only"> (opens in a new tab)</span>;

function Row({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex gap-3 py-3 first:pt-0 last:pb-0">
      <span className="bg-surface-container text-primary-container flex size-8 shrink-0 items-center justify-center rounded-lg">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <dt className="font-label-sm text-label-sm text-secondary">{label}</dt>
        <dd className="mt-0.5 wrap-break-word">{children}</dd>
      </div>
    </div>
  );
}

const linkClass = 'text-primary-container hover:underline';

export function ListingInformation({
  listing,
  cityName,
  labels,
}: {
  listing: ListingDetail;
  cityName: string | null;
  labels: ListingContent['information'];
}) {
  const address = fullAddress(listing.address, cityName);
  const phones = [
    ...new Set(
      [listing.phone_primary, listing.phone_secondary]
        .map((p) => p?.trim())
        .filter((p): p is string => Boolean(p)),
    ),
  ];
  const email = listing.email?.trim().toLowerCase() || null;
  const website = websiteLink(listing.website);
  const socials = socialLinks(listing.social_links);
  const whatsapp = listing.whatsapp_masked?.trim() || null;
  if (!address && !phones.length && !whatsapp && !email && !website && !socials.length) return null;

  return (
    <section className="surface-card p-5">
      <h2 className="font-title-md text-title-md text-on-surface">{labels.heading}</h2>

      <dl className="font-body-md text-body-md text-on-surface mt-4 divide-y divide-[var(--border)]">
        {address ? (
          <Row label={labels.address} icon={pinIcon}>
            {address}
          </Row>
        ) : null}
        {phones.length > 0 ? (
          <Row label={labels.phone} icon={phoneIcon}>
            {phones.map((p) => (
              <span key={p} className="block w-fit">
                {p}
              </span>
            ))}
          </Row>
        ) : null}
        {/* Masked like the phone, and never a link: a wa.me address spells the number out. */}
        {whatsapp ? (
          <Row label={labels.whatsapp} icon={chatIcon}>
            {whatsapp}
          </Row>
        ) : null}
        {email ? (
          <Row label={labels.email} icon={mailIcon}>
            <a href={`mailto:${email}`} className={`${linkClass} break-all`}>
              {email}
            </a>
          </Row>
        ) : null}
        {website ? (
          <Row label={labels.website} icon={globeIcon}>
            <a
              href={website.href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={`${linkClass} break-all`}
            >
              {website.host}
              {newTab}
            </a>
          </Row>
        ) : null}
        {socials.length > 0 ? (
          <Row label={labels.social} icon={shareIcon}>
            <ul className="flex flex-wrap gap-2">
              {socials.map((s, i) => (
                <li key={`${i}-${s.href}`}>
                  <a
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="border-border-subtle bg-surface-card text-on-surface hover:border-primary-container hover:text-primary-container font-label-sm text-label-sm inline-flex items-center rounded-full border px-3 py-1 transition-colors"
                  >
                    {s.label}
                    {newTab}
                  </a>
                </li>
              ))}
            </ul>
          </Row>
        ) : null}
      </dl>
    </section>
  );
}
