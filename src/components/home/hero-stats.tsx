import type { CSSProperties, ReactNode } from 'react';
import { Icon, type IconName } from '@/components/icon';
import type { ReviewSummary } from '@/lib/queries';
import type { DirectoryStats } from '@/lib/directory-stats';
import type { SectionValues } from '@/lib/content/schema';
import type { HOME_PAGE } from '@/lib/content/pages/home';
import { CountUp } from './count-up';

export type HeroStatsContent = SectionValues<(typeof HOME_PAGE)['sections']['stats']>;
type Box = HeroStatsContent['boxes'][number];

// Bobs up and down; each cell sets --float-delay so the icons move out of step.
const FLOAT = 'inline-flex motion-safe:animate-float';

const TONES = ['text-brand-600', 'text-accent-500'];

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
        <p className="font-display text-on-surface text-[22px] leading-tight font-extrabold break-words">
          {value}
        </p>
        <p className="text-secondary text-sm">{label}</p>
      </div>
    </>
  );
}

const FIVE = [1, 2, 3, 4, 5];

function StarRow({ className, width }: { className: string; width?: string }) {
  return (
    <span className={`flex ${className}`} style={width ? { width } : undefined}>
      {FIVE.map((i) => (
        <Icon key={i} name="star_filled" size={22} />
      ))}
    </span>
  );
}

/** Grey stars with gold ones clipped on top to the real average, so 4.3 fills 86%. */
function Rating({ average, count, label }: { average: number; count?: number; label: string }) {
  return (
    // Below sm the cell is half of a 320px screen: stars, score and label stack.
    <div className="grid justify-items-center gap-y-1.5 sm:grid-cols-[auto_auto] sm:items-center sm:gap-x-3">
      <span aria-hidden className={`relative ${FLOAT}`}>
        <StarRow className="text-[#d9dee7]" />
        <StarRow
          className="text-hero-star absolute inset-y-0 left-0 overflow-hidden"
          width={`${(average / 5) * 100}%`}
        />
      </span>
      <span aria-hidden className="font-display text-on-surface text-base leading-tight font-bold">
        <CountUp to={average} format="score" />
        /5
      </span>
      <span aria-hidden className="text-secondary text-sm sm:col-start-1">
        {label}
      </span>
      <span className="sr-only">
        {label}: {average.toFixed(1)} out of 5
        {count
          ? ` from ${count.toLocaleString('en-US')} ${count === 1 ? 'review' : 'reviews'}`
          : ''}
      </span>
    </div>
  );
}

/** One box, or null when it is hidden or has no figure to show. */
function boxContent(
  box: Box,
  tone: string,
  stats: DirectoryStats,
  rating: ReviewSummary | null,
): ReactNode {
  if (!box.show) return null;
  const own = box.value.trim();
  if (box.source === 'rating') {
    const typed = own ? Number(own.replace(/\s*\/\s*5$/, '')) : NaN;
    if (own && Number.isFinite(typed)) {
      return <Rating average={Math.min(Math.max(typed, 0), 5)} label={box.label} />;
    }
    if (!own) {
      return rating ? (
        <Rating average={Math.min(rating.average, 5)} count={rating.count} label={box.label} />
      ) : null;
    }
  }
  const live =
    box.source === 'listings'
      ? stats.businessesListed
      : box.source === 'cities'
        ? stats.citiesWithListings
        : box.source === 'reviewed' && stats.businessesListed
          ? 100
          : null;
  if (!own && !live) return null;
  return (
    <Figure
      icon={box.icon}
      tone={tone}
      value={
        own || <CountUp to={live!} format={box.source === 'reviewed' ? 'percent' : 'compact'} />
      }
      label={box.label}
    />
  );
}

// Literal class names so Tailwind generates them: one row up to five boxes, then two.
const COLUMNS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-2 lg:grid-cols-4',
  5: 'grid-cols-2 lg:grid-cols-5',
  6: 'grid-cols-2 lg:grid-cols-3 lg:gap-y-8',
  7: 'grid-cols-2 lg:grid-cols-4 lg:gap-y-8',
  8: 'grid-cols-2 lg:grid-cols-4 lg:gap-y-8',
};

// Stacked below sm, where a cell is half of a 320px screen; icon beside the text from sm up.
const CELL =
  'flex min-w-0 flex-col items-center justify-center gap-2 text-center sm:flex-row sm:gap-4 sm:text-left lg:px-2 lg:py-1';

/**
 * The band under the dark hero. The boxes, their order and any typed figure
 * come from Admin → Content; a live box whose number failed to load or is zero
 * is left out, and the strip renders nothing when every box is.
 */
export function HeroStats({
  content: c,
  stats,
  rating,
}: {
  content: HeroStatsContent;
  stats: DirectoryStats;
  rating: ReviewSummary | null;
}) {
  const cells = c.boxes.flatMap((box, i) => {
    const node = boxContent(box, TONES[i % TONES.length]!, stats, rating);
    return node ? [node] : [];
  });
  const n = cells.length;
  if (n === 0) return null;

  return (
    <div className="bg-hero-strip">
      {/* The padding sits on the list, not the cells, so the lg dividers stop
          short of the band's edges as in the design. */}
      <ul
        aria-label="Directory at a glance"
        className={`container-page grid gap-x-4 gap-y-6 py-7 lg:gap-x-0 lg:py-8 ${
          n <= 5 ? 'lg:divide-x lg:divide-[#dde3ee]' : ''
        } ${COLUMNS[n]}`}
      >
        {cells.map((cell, i) => (
          <li
            key={i}
            // Cells rise in one after another, then their icons float out of step.
            style={
              {
                '--rise-delay': `${i * 120}ms`,
                '--float-delay': `${i * -0.8}s`,
              } as CSSProperties
            }
            className={`${CELL} motion-safe:animate-rise ${
              n > 1 && n % 2 && i === n - 1 ? 'col-span-2 lg:col-span-1' : ''
            }`}
          >
            {cell}
          </li>
        ))}
      </ul>
    </div>
  );
}
