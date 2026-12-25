import Link from 'next/link';
import { BROWSE_SORTS, type BrowseSort } from '@/lib/browse';
import type { ResultsContent } from '@/lib/content/pages/directory';
import { Icon, type IconName } from '@/components/icon';
import { fill } from './fill';
import { listingsHref, type ListingsParams } from './href';
import { SortSelect } from './sort-select';

const NUMBER = new Intl.NumberFormat('en-US');

/** Above the directory's results: how many there are, their order, and grid or list. */
export function ResultsToolbar({
  total,
  sort,
  params,
  labels: t,
}: {
  total: number;
  sort: BrowseSort;
  params: ListingsParams;
  labels: ResultsContent;
}) {
  const sortLabels: Record<BrowseSort, string> = {
    featured: t.sort_featured,
    newest: t.sort_newest,
    oldest: t.sort_oldest,
    rating: t.sort_rating,
    alphabetical: t.sort_alphabetical,
  };
  const views: { view: 'list' | undefined; icon: IconName; label: string }[] = [
    { view: undefined, icon: 'grid_view', label: t.view_grid },
    { view: 'list', icon: 'checklist', label: t.view_list },
  ];

  return (
    <div className="surface-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <p className="font-label-md text-label-md text-on-surface font-semibold">
        {fill(total === 1 ? t.count_one : t.count_many, { count: NUMBER.format(total) })}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <SortSelect
          params={{ ...params, sort }}
          label={t.sort_label}
          options={BROWSE_SORTS.map((s) => ({ key: s.key, label: sortLabels[s.key] }))}
        />
        {views.map((v) => {
          const current = params.view === v.view;
          return (
            <Link
              key={v.label}
              href={listingsHref({ ...params, view: v.view, page: undefined })}
              scroll={false}
              aria-label={v.label}
              title={v.label}
              aria-current={current ? 'true' : undefined}
              className={`grid size-10 place-items-center rounded-lg border transition-colors ${
                current
                  ? 'border-brand-500 bg-brand-50 text-brand-800'
                  : 'text-secondary border-[var(--border)] hover:bg-[var(--surface-2)]'
              }`}
            >
              <Icon name={v.icon} size={20} />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
