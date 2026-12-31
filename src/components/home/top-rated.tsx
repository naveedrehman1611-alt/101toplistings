import Link from 'next/link';
import { Icon, type IconName } from '@/components/icon';
import { EmptyState } from '@/components/ui';
import type { DirectoryStats } from '@/lib/directory-stats';
import type { HomeListings } from '@/lib/home-listings';
import { isRemoved, moved } from '@/lib/moves';
import { getMoves } from '@/lib/site-settings';
import type { LinkValue, SectionValues } from '@/lib/content/schema';
import type { HOME_PAGE } from '@/lib/content/pages/home';
import { ListingTabs, type ListingTab } from './listing-tabs';

export type TopRatedContent = SectionValues<(typeof HOME_PAGE)['sections']['top_rated']>;

/** Puts a live number into "View all {count} businesses"; without one the words stand alone. */
function counted(label: string, count: number | null): string | null {
  const text = label
    .replace('{count}', count ? count.toLocaleString('en-US') : '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return text || null;
}

function MoreButton({ link, icon }: { link: LinkValue; icon?: IconName }) {
  if (!link.label || !link.href) return undefined;
  return (
    <Link
      href={link.href}
      className="bg-primary-container font-label-md text-label-md text-on-primary hover:bg-primary focus-visible:ring-primary-container inline-flex items-center gap-2 rounded-lg px-5 py-2.5 shadow-xs transition-all hover:shadow-sm focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden"
    >
      {icon ? <Icon name={icon} size={18} /> : null}
      <span>{link.label}</span>
    </Link>
  );
}

/** New, featured and verified listings, with filters; the cards come from getHomeListings(). */
export async function TopRated({
  content: c,
  listings,
  stats,
}: {
  content: TopRatedContent;
  /** Null when the directory could not be read: the section is then left out. */
  listings: HomeListings | null;
  stats: DirectoryStats;
}) {
  if (!listings) return null;
  const moves = await getMoves();
  const featured = '/featured-businesses';

  const tabs: ListingTab[] = [
    {
      list: 'all',
      label: c.tab_all,
      href: '/business-directory',
      viewAll: counted(c.view_all, stats.businessesListed),
    },
    {
      list: 'featured',
      label: c.tab_featured,
      href: moved(featured, moves),
      viewAll: isRemoved(featured, moves) ? null : counted(c.view_featured, null),
    },
    {
      list: 'verified',
      label: c.tab_verified,
      href: '/business-directory?verified=1',
      viewAll: counted(c.view_verified, stats.verifiedListings),
    },
    {
      list: 'recent',
      label: c.tab_new,
      href: '/business-directory?sort=newest',
      viewAll: counted(c.view_new, null),
    },
  ];

  return (
    <section className="container-page py-20" aria-labelledby="home-listings">
      <div className="mb-6 max-w-2xl">
        {c.eyebrow ? (
          <span className="font-label-sm text-label-sm text-primary-container font-semibold tracking-wider uppercase">
            {c.eyebrow}
          </span>
        ) : null}
        <h2
          id="home-listings"
          className="font-headline-lg text-headline-lg-mobile text-on-surface md:text-headline-lg mt-1"
        >
          {c.heading}
        </h2>
        {c.intro ? (
          <p className="font-body-md text-body-md text-on-surface-variant mt-2">{c.intro}</p>
        ) : null}
      </div>

      {listings.lists.all.length > 0 ? (
        <ListingTabs
          tabs={tabs}
          cards={listings.cards}
          lists={listings.lists}
          featuredEmpty={
            <EmptyState
              title={c.featured_empty_title}
              body={c.featured_empty_body}
              action={<MoreButton link={c.featured_empty_button} />}
            />
          }
        />
      ) : (
        <EmptyState
          title={c.empty_title}
          body={c.empty_body}
          action={<MoreButton link={c.empty_button} icon={c.empty_button_icon} />}
        />
      )}
    </section>
  );
}
