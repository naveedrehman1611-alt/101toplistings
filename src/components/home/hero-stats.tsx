import type { CSSProperties, ReactNode } from 'react';
import { Icon } from '@/components/icon';
import { TrustpilotWidget } from '@/components/trustpilot-widget';
import type { ReviewSummary } from '@/lib/queries';
import type { DirectoryStats } from '@/lib/directory-stats';
import { statFigures, type StatFigure } from '@/lib/stat-boxes';
import type { SectionValues } from '@/lib/content/schema';
import type { HOME_PAGE } from '@/lib/content/pages/home';
import { CountUp } from './count-up';
import { ReviewBadge } from './review-badge';
import { Stars } from './stars';

export type HeroStatsContent = SectionValues<(typeof HOME_PAGE)['sections']['stats']>;

// Bobs up and down; each cell sets --float-delay so the icons move out of step.
const FLOAT = 'inline-flex motion-safe:animate-float';

const TONES = ['text-brand-600', 'text-accent-500'];

function Rating({ average, count, label }: Extract<StatFigure, { kind: 'rating' }>) {
  return (
    // Below sm the cell is half of a 320px screen: stars, score and label stack.
    <div className="grid justify-items-center gap-y-1.5 sm:grid-cols-[auto_auto] sm:items-center sm:gap-x-3">
      <span className={FLOAT}>
        <Stars average={average} />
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

function Cell({ box, tone }: { box: StatFigure; tone: string }): ReactNode {
  if (box.kind === 'rating') return <Rating {...box} />;
  if (box.kind === 'trustpilot') {
    return <TrustpilotWidget href={box.href} label={box.label} className="max-w-72" />;
  }
  return (
    <>
      <span className={`${FLOAT} ${tone}`}>
        <Icon name={box.icon} size={40} />
      </span>
      <div className="min-w-0">
        <p className="font-display text-on-surface text-[22px] leading-tight font-extrabold break-words">
          {typeof box.value === 'string' ? box.value : <CountUp {...box.value} />}
        </p>
        <p className="text-secondary text-sm">{box.label}</p>
      </div>
    </>
  );
}

// Literal class names so Tailwind generates them: one row up to five boxes
// (six on wide screens), then two.
const COLUMNS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-2 lg:grid-cols-4',
  5: 'grid-cols-2 lg:grid-cols-5',
  6: 'grid-cols-2 lg:grid-cols-3 lg:gap-y-8 xl:grid-cols-6',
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
  trustpilot,
}: {
  content: HeroStatsContent;
  stats: DirectoryStats;
  rating: ReviewSummary | null;
  /** Our Trustpilot page; blank when it is not set. */
  trustpilot: string;
}) {
  const boxes = statFigures(c.boxes, { stats, rating, trustpilot });
  const n = boxes.length;
  if (n === 0) return null;
  // In two columns the Trustpilot button takes the last row to itself, and so
  // does the last of the other boxes when their number is odd.
  const plain = boxes.filter((b) => b.kind !== 'trustpilot');
  const lone = plain.length % 2 && n > 1 ? plain.at(-1) : undefined;

  return (
    <div className="bg-hero-strip">
      {/* The padding sits on the list, not the cells, so the lg dividers stop
          short of the band's edges as in the design. */}
      <ul
        aria-label="Directory at a glance"
        className={`container-page grid gap-x-4 gap-y-6 py-7 lg:gap-x-0 lg:py-8 ${
          n <= 5
            ? 'lg:divide-x lg:divide-[#dde3ee]'
            : n === 6
              ? 'xl:divide-x xl:divide-[#dde3ee]'
              : ''
        } ${COLUMNS[n]}`}
      >
        {boxes.map((box, i) => (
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
              box.kind === 'trustpilot'
                ? `order-last lg:order-none ${n > 1 ? 'col-span-2 lg:col-span-1' : ''}`
                : box === lone
                  ? 'col-span-2 lg:col-span-1'
                  : ''
            }`}
          >
            <Cell box={box} tone={TONES[i % TONES.length]!} />
          </li>
        ))}
      </ul>
      {c.badge_show && rating ? (
        <ReviewBadge
          content={c}
          rating={rating}
          // One link to Trustpilot is enough: the box above has it when it is shown.
          trustpilot={boxes.some((b) => b.kind === 'trustpilot') ? '' : trustpilot}
        />
      ) : null}
    </div>
  );
}
