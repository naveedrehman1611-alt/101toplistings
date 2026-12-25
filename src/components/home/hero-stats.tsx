import type { CSSProperties, ReactNode } from 'react';
import { Icon, type IconName } from '@/components/icon';
import type { DirectoryStats } from '@/lib/directory-stats';
import type { SectionValues } from '@/lib/content/schema';
import type { HOME_PAGE } from '@/lib/content/pages/home';
import { CountUp } from './count-up';

export type HeroStatsContent = SectionValues<(typeof HOME_PAGE)['sections']['stats']>;

// Bobs up and down; each cell sets --float-delay so the icons move out of step.
const FLOAT = 'inline-flex motion-safe:animate-float';

function Figure({
  icon,
  tone,
  value,
  label,
}: {
  icon: IconName;
  tone: string;
  value: ReactNode;
  label: string;
}) {
  return (
    <>
      <span className={`${FLOAT} ${tone}`}>
        <Icon name={icon} size={40} />
      </span>
      <div className="min-w-0">
        <p className="font-display text-on-surface text-[22px] leading-tight font-extrabold">
          {value}
        </p>
        <p className="text-secondary text-sm">{label}</p>
      </div>
    </>
  );
}

// Literal class names so Tailwind generates them: one column per visible cell.
const COLUMNS = ['', 'grid-cols-1', 'grid-cols-2'];

// Stacked below sm, where a cell is half of a 320px screen; icon beside the text from sm up.
const CELL =
  'flex min-w-0 flex-col items-center justify-center gap-2 text-center sm:flex-row sm:gap-4 sm:text-left lg:py-1';

/**
 * The band under the dark hero. Every figure is live: a cell whose number
 * failed to load or is zero is left out, and the strip renders nothing when
 * both are.
 */
export function HeroStats({
  content: c,
  stats,
}: {
  content: HeroStatsContent;
  stats: DirectoryStats;
}) {
  const listings = stats.businessesListed ?? 0;
  const cities = stats.citiesWithListings ?? 0;
  const cells: { key: string; content: ReactNode }[] = [];
  if (listings > 0) {
    cells.push({
      key: 'listings',
      content: (
        <Figure
          icon={c.listings_icon}
          tone="text-brand-600"
          value={<CountUp to={listings} format="compact" />}
          label={c.businesses_listed_label}
        />
      ),
    });
  }
  if (cities > 0) {
    cells.push({
      key: 'cities',
      content: (
        <Figure
          icon={c.cities_icon}
          tone="text-accent-500"
          value={<CountUp to={cities} format="compact" />}
          label={c.cities_with_listings_label}
        />
      ),
    });
  }
  if (cells.length === 0) return null;

  return (
    <div className="bg-hero-strip">
      {/* The padding sits on the list, not the cells, so the lg dividers stop
          short of the band's edges as in the design. */}
      <ul
        aria-label="Directory at a glance"
        className={`container-page grid gap-x-4 gap-y-6 py-7 lg:gap-0 lg:divide-x lg:divide-[#dde3ee] lg:py-8 ${COLUMNS[cells.length]}`}
      >
        {cells.map((cell, i) => (
          <li
            key={cell.key}
            // Cells rise in one after another, then their icons float out of step.
            style={
              {
                '--rise-delay': `${i * 120}ms`,
                '--float-delay': `${i * -0.8}s`,
              } as CSSProperties
            }
            className={`${CELL} motion-safe:animate-rise`}
          >
            {cell.content}
          </li>
        ))}
      </ul>
    </div>
  );
}
