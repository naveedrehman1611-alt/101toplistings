'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  clashPairs,
  withPair,
  type ClashPair,
  type IndexPage,
  type SeoIndex,
} from '@/lib/page-seo';
import { keywordsFine } from '@/lib/seo-page-actions';
import type { SeoRules } from '@/lib/seo-rules';
import { Section, inputCls, rowAct } from '../kit';
import { toast } from '../toaster';

const cell = 'border-b border-[#EEF2F7] px-5 py-2 text-left align-top font-normal';

function PageName({ page }: { page: IndexPage }) {
  return (
    <span className="block min-w-0">
      <Link
        href={page.kind === 'post' ? page.edit : `${page.edit}?tab=keywords`}
        className="font-semibold text-[#062347] hover:text-[#0C8226]"
      >
        {page.name}
      </Link>
      <span className="block text-[12.5px] break-all text-[#64748B]">
        {page.kind === 'post' ? 'Blog post, ' : ''}
        {page.path}
      </span>
    </span>
  );
}

/** Which page is for which keyword, and where two of them want the same one. */
export function KeywordMap({
  index,
  rules,
  onIndex,
}: {
  index: SeoIndex;
  rules: SeoRules;
  onIndex: (i: SeoIndex) => void;
}) {
  const [q, setQ] = useState('');
  const pairs = useMemo(() => clashPairs(index, rules), [index, rules]);
  const open = pairs.filter((p) => !p.fine);
  const fine = pairs.filter((p) => p.fine);
  const inTrouble = new Set(open.flatMap((p) => [p.a.id, p.b.id]));
  const words = q.trim().toLowerCase();
  const pages = index.pages
    .filter((p) => p.counted)
    .filter((p) => !words || `${p.keyword} ${p.name} ${p.path}`.toLowerCase().includes(words))
    .sort(
      (a, b) =>
        Number(!a.keyword) - Number(!b.keyword) ||
        Number(inTrouble.has(b.id)) - Number(inTrouble.has(a.id)) ||
        a.keyword.localeCompare(b.keyword),
    );
  const pair = (p: ClashPair) => (
    <Pair
      key={`${p.a.id} ${p.b.id}`}
      pair={p}
      onFine={async (ok) => {
        const two = [p.a, p.b].map(({ id, keyword }) => ({ id, keyword }));
        const r = await keywordsFine(two[0], two[1], ok).catch(() => null);
        if (r?.ok) onIndex(withPair(index, r.pair, ok));
        else toast(r?.error ?? 'That did not work. Try again.', { tone: 'error' });
      }}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <Section
        title="Two pages for one keyword"
        description="They take visitors from each other, because Google has to choose one."
        bodyClassName="px-5 pt-2 pb-4"
      >
        {open.length ? (
          <ul className="m-0 list-none divide-y divide-[#EEF2F7] p-0">{open.map(pair)}</ul>
        ) : (
          <p className="m-0 py-2 text-[13.5px] text-[#166534]">✓ No two pages want the same one.</p>
        )}
        {fine.length ? (
          <details className="mt-2">
            <summary className="cursor-pointer text-[13px] font-semibold text-[#1884E7]">
              {fine.length} you said {fine.length === 1 ? 'is' : 'are'} fine
            </summary>
            <ul className="m-0 mt-1 list-none divide-y divide-[#EEF2F7] p-0">{fine.map(pair)}</ul>
          </details>
        ) : null}
      </Section>

      <Section
        title="Every keyword"
        description="Pages that are live and in Google, and the blog."
        aside={
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search"
            aria-label="Search keywords"
            className={`${inputCls} !h-8 !w-44`}
          />
        }
        bodyClassName="overflow-x-auto"
      >
        <table className="w-full border-collapse text-[13.5px]">
          <thead>
            <tr className="text-[12px] text-[#64748B]">
              <th className={cell}>Keyword</th>
              <th className={cell}>Page</th>
              <th className={cell}>Times on it</th>
              <th className={cell}>In 100 words</th>
            </tr>
          </thead>
          <tbody>
            {pages.map((p) => {
              const per100 = p.times && p.words ? (p.times / p.words) * 100 : 0;
              return (
                <tr key={p.id}>
                  <td className={`${cell} font-semibold text-[#062347]`}>
                    {p.keyword || (
                      <span className="font-normal text-[#B45309]">No keyword yet</span>
                    )}
                    {inTrouble.has(p.id) ? (
                      <span className="ml-2 rounded bg-[#FEF3C7] px-1.5 py-px text-[11px] font-semibold text-[#92400E]">
                        On two pages
                      </span>
                    ) : null}
                  </td>
                  <td className={cell}>
                    <PageName page={p} />
                  </td>
                  <td className={cell}>{p.times ?? ''}</td>
                  <td className={cell}>{p.times === null ? '' : per100.toFixed(1)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {pages.length ? null : (
          <p className="m-0 px-5 py-6 text-center text-[13.5px] text-[#64748B]">No page matches.</p>
        )}
      </Section>
    </div>
  );
}

function Pair({
  pair: { a, b, kind, fine },
  onFine,
}: {
  pair: ClashPair;
  onFine: (ok: boolean) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <li className="flex flex-wrap items-start gap-x-5 gap-y-2 py-3 text-[13.5px]">
      <span className="w-full text-[12.5px] font-semibold text-[#92400E] sm:w-28">
        {fine ? 'Fine' : kind === 'same' ? 'Same keyword' : 'Nearly the same'}
      </span>
      {[a, b].map((p) => (
        <span key={p.id} className="min-w-0 flex-1 basis-52">
          <PageName page={p} />
          <span className="block text-[12.5px] text-[#334155]">“{p.keyword}”</span>
        </span>
      ))}
      <button
        type="button"
        disabled={busy}
        aria-label={`${fine ? 'Check again' : 'It is fine'}: ${a.name} and ${b.name}`}
        className={rowAct.ok}
        onClick={async () => {
          setBusy(true);
          await onFine(!fine);
          setBusy(false);
        }}
      >
        {fine ? 'Check again' : 'It is fine'}
      </button>
    </li>
  );
}
