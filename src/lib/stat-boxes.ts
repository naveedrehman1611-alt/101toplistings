import type { IconName } from '@/components/icon';
import type { DirectoryStats } from './directory-stats';
import type { ReviewSummary } from './queries';
import type { SectionValues } from './content/schema';
import type { HOME_PAGE } from './content/pages/home';

type Box = SectionValues<(typeof HOME_PAGE)['sections']['stats']>['boxes'][number];

/** One box of the stats strip, worked out: what the homepage and the About page draw. */
export type StatFigure =
  | {
      kind: 'figure';
      icon: IconName;
      label: string;
      /** Text the admin typed, or a live number to count up to. */
      value: string | { to: number; format: 'compact' | 'percent' };
    }
  | { kind: 'rating'; label: string; average: number; count?: number }
  | { kind: 'trustpilot'; label: string; href: string };

/** The box as it is drawn, or null when it is hidden or has nothing to show. */
function figure(
  box: Box,
  stats: DirectoryStats,
  rating: ReviewSummary | null,
  trustpilot: string,
): StatFigure | null {
  const { source, label, icon } = box;
  if (!box.show) return null;
  if (source === 'trustpilot') {
    return trustpilot ? { kind: 'trustpilot', label, href: trustpilot } : null;
  }
  const own = box.value.trim();
  if (source === 'rating') {
    const typed = own ? Number(own.replace(/\s*\/\s*5$/, '')) : NaN;
    if (Number.isFinite(typed)) {
      return { kind: 'rating', label, average: Math.min(Math.max(typed, 0), 5) };
    }
    if (!own) {
      return rating
        ? { kind: 'rating', label, average: Math.min(rating.average, 5), count: rating.count }
        : null;
    }
  }
  if (own) return { kind: 'figure', icon, label, value: own };
  const live = {
    custom: null,
    listings: stats.businessesListed,
    countries: stats.countriesWithListings,
    cities: stats.citiesWithListings,
    reviewed: stats.businessesListed ? 100 : null,
    verified: stats.verifiedListings,
    recent: stats.recentListings,
    rating: null,
  }[source];
  // A failed read and a zero both leave the box out: "0 countries" helps nobody.
  if (!live) return null;
  const format = source === 'reviewed' ? 'percent' : 'compact';
  return { kind: 'figure', icon, label, value: { to: live, format } };
}

/**
 * The boxes set in Admin → Content → Home → Stats strip, in their order. The one
 * place that turns a box into a figure, so the two pages cannot disagree.
 */
export function statFigures(
  boxes: Box[],
  {
    stats,
    rating = null,
    trustpilot,
  }: { stats: DirectoryStats; rating?: ReviewSummary | null; trustpilot: string },
): StatFigure[] {
  return boxes.flatMap((box) => figure(box, stats, rating, trustpilot) ?? []);
}
