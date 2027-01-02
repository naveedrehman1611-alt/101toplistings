'use client';

import { useRouter } from 'next/navigation';
import { listingsHref, type ListingsParams } from './href';

/**
 * The order of the results. Choosing one goes straight there; without
 * JavaScript the same form is submitted with its own button.
 */
export function SortSelect({
  params,
  label,
  options,
}: {
  params: ListingsParams;
  label: string;
  options: { key: string; label: string }[];
}) {
  const router = useRouter();
  const kept = {
    q: params.q,
    category: params.category,
    country: params.country,
    city: params.city,
    rating: params.rating?.toString(),
    verified: params.verified ? '1' : undefined,
    view: params.view,
  };

  return (
    <form action="/business-directory" className="flex items-center gap-2">
      {Object.entries(kept).map(([name, value]) =>
        value ? <input key={name} type="hidden" name={name} value={value} /> : null,
      )}
      <label className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
        <span className="whitespace-nowrap">{label}</span>
        <select
          // Follows the address, so Back shows the order that is really in use.
          key={params.sort}
          name="sort"
          defaultValue={params.sort}
          onChange={(e) =>
            // A new order starts again from the first page.
            router.push(
              listingsHref({
                ...params,
                sort: e.target.value as ListingsParams['sort'],
                page: undefined,
              }),
              {
                scroll: false,
              },
            )
          }
          className="text-on-surface focus:border-primary-container focus:ring-primary-container/20 h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 outline-hidden focus:ring-2"
        >
          {options.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <noscript>
        <button className="h-10 rounded-lg border border-[var(--border)] px-3 text-sm">OK</button>
      </noscript>
    </form>
  );
}
