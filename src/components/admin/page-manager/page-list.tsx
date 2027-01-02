'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Pill, btn, card, rowAct } from '../kit';
import type { Verdict } from '@/lib/page-seo';
import { BringBack } from './bring-back';
import { SeoBadge } from './desk';

export type ListRow = {
  key: string;
  title: string;
  path: string;
  depth: number;
  /** A page made here, or one of the website's own. */
  kind: 'mine' | 'site';
  status: 'draft' | 'published' | null;
  /** Where its editor is; a removed page has none. */
  edit: string | null;
  /** What a page inside it starts from. */
  inside: string | null;
  notes: string[];
  /** What changed on a page of the website since the page manager came. */
  changes?: string;
  locked?: boolean;
  /** Where the visitors of a removed page go. */
  removed?: string | null;
  /** What the SEO check makes of it; a removed page is not checked. */
  seo: Verdict | null;
};

const FILTERS = [
  ['all', 'All pages'],
  ['mine', 'My pages'],
  ['draft', 'Drafts'],
  ['site', 'Website pages'],
  ['fix', 'SEO needs fixing'],
  ['same', 'Same keyword on two pages'],
  ['changed', 'Website pages I changed'],
  ['removed', 'Removed pages'],
] as const;
type Filter = (typeof FILTERS)[number][0];

function fits(r: ListRow, f: Filter, same: ReadonlySet<string>): boolean {
  if (f === 'removed') return Boolean(r.removed);
  if (r.removed) return false;
  if (f === 'all') return true;
  if (f === 'draft') return r.status === 'draft';
  if (f === 'fix') return Boolean(r.seo?.bad);
  if (f === 'same') return same.has(r.key);
  return f === 'changed' ? Boolean(r.changes) : r.kind === f;
}

/** Every page of the website, each under the page it stands in. */
export function PageList({
  rows,
  same,
  admin,
}: {
  rows: ListRow[];
  /** The pages that want a keyword another page wants too. */
  same: ReadonlySet<string>;
  admin: boolean;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const words = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        fits(r, filter, same) && (!words || `${r.title} ${r.path}`.toLowerCase().includes(words)),
    );
  }, [rows, filter, q, same]);
  // Out of its tree a page stands on its own line.
  const flat = filter !== 'all' || Boolean(q.trim());

  return (
    <div className={card}>
      <div className="flex flex-wrap items-center gap-3 border-b border-[#E2E8F0] px-4 py-3">
        <div className="flex flex-wrap gap-1">
          {FILTERS.filter(
            ([value]) => value !== 'removed' || rows.some((r) => fits(r, value, same)),
          ).map(([value, name]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className="flex h-[30px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[13px] font-semibold text-[#334155] aria-pressed:border-[#062347] aria-pressed:bg-[#062347] aria-pressed:text-white"
            >
              {name}
              <span className="text-[11.5px] opacity-70">
                {rows.filter((r) => fits(r, value, same)).length}
              </span>
            </button>
          ))}
        </div>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name or address"
          aria-label="Search pages"
          className="ml-auto h-8 w-[260px] max-w-full rounded-lg border border-[#E2E8F0] px-2.5 text-[13px] outline-none focus:border-[#1884E7]"
        />
      </div>
      {shown.length ? (
        <ul className="m-0 list-none divide-y divide-[#EEF2F7] p-0">
          {shown.map((r) => (
            <li
              key={r.key}
              className="flex flex-wrap items-center gap-x-2.5 gap-y-1 py-2.5 pr-3"
              style={{ paddingLeft: 16 + (flat ? 0 : r.depth * 24) }}
            >
              <div className="min-w-0 flex-1 basis-56">
                <div className="flex items-center gap-2">
                  {r.depth && !flat ? (
                    <span aria-hidden className="text-[#94A3B8]">
                      ↳
                    </span>
                  ) : null}
                  {r.edit ? (
                    <Link
                      href={r.edit}
                      className="truncate text-[14px] font-semibold text-[#062347] hover:text-[#0C8226]"
                    >
                      {r.title}
                    </Link>
                  ) : (
                    <span className="truncate text-[14px] font-semibold text-[#334155]">
                      {r.title}
                    </span>
                  )}
                  {r.kind === 'site' ? (
                    <span className="rounded bg-[#EFF4FF] px-1.5 py-px text-[11px] font-semibold text-[#1E40AF]">
                      Website
                    </span>
                  ) : (
                    <Pill tone={r.status ?? 'draft'}>
                      {r.status === 'published' ? 'Published' : 'Draft'}
                    </Pill>
                  )}
                  {r.seo && r.edit ? (
                    <Link
                      href={`${r.edit}?tab=seo`}
                      className="hidden hover:no-underline sm:inline-flex"
                    >
                      <SeoBadge verdict={r.seo} />
                    </Link>
                  ) : null}
                  {r.locked ? (
                    <span className="shrink-0 rounded bg-[#F1F5F9] px-1.5 py-px text-[11px] font-semibold text-[#475569]">
                      Locked
                    </span>
                  ) : null}
                  {r.changes ? (
                    <span className="shrink-0 rounded bg-[#FEF3C7] px-1.5 py-px text-[11px] font-semibold text-[#92400E]">
                      {r.changes}
                    </span>
                  ) : null}
                </div>
                <div className="truncate text-[12.5px] text-[#64748B]">
                  {[r.path, ...r.notes].join(' · ')}
                </div>
              </div>
              {r.inside ? (
                <Link
                  href={`/admin/pages/new?in=${encodeURIComponent(r.inside)}`}
                  className={`${rowAct.ok} hover:no-underline`}
                >
                  + Inside
                </Link>
              ) : null}
              {r.edit ? (
                <Link href={r.edit} className={`${rowAct.base} hover:no-underline`}>
                  Edit
                </Link>
              ) : null}
              {r.removed && admin ? <BringBack route={r.key} className={rowAct.ok} /> : null}
              {r.status !== 'draft' && !r.removed ? (
                <a
                  href={r.path}
                  target="_blank"
                  rel="noopener"
                  className={`${rowAct.base} hover:no-underline`}
                >
                  View ↗
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <div className="px-5 py-10 text-center text-[13.5px] text-[#64748B]">
          <p className="m-0 mb-3">
            {q
              ? 'No page matches.'
              : filter === 'mine'
                ? 'You have not made a page yet.'
                : filter === 'changed'
                  ? 'Every page of the website is as it was.'
                  : filter === 'fix'
                    ? 'No page has an SEO mistake.'
                    : filter === 'same'
                      ? 'No two pages want the same keyword.'
                      : 'No page here.'}
          </p>
          {filter === 'mine' && !q ? (
            <Link href="/admin/pages/new" className={`${btn.primary} hover:no-underline`}>
              + New page
            </Link>
          ) : null}
        </div>
      )}
    </div>
  );
}
