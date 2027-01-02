'use client';

import { useMemo, useState } from 'react';
import { clashPairs } from '@/lib/page-seo';
import type { SeoBase } from '@/lib/seo-index';
import { KeywordMap } from './keyword-map';
import { PageList, type ListRow } from './page-list';
import { RulesForm } from './rules-form';

const TABS = [
  ['all', 'All pages'],
  ['map', 'Keyword map'],
  ['rules', 'SEO rules 2027'],
] as const;

/** Admin → Pages: the list, which page is for which keyword, and the rules. */
export function PagesDesk({ rows, seo, admin }: { rows: ListRow[]; seo: SeoBase; admin: boolean }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('all');
  const [index, setIndex] = useState(seo.index);
  // Checked again on the server, after the rules were changed.
  const [from, setFrom] = useState(seo.index);
  if (from !== seo.index) {
    setFrom(seo.index);
    setIndex(seo.index);
  }
  const same = useMemo(
    () =>
      new Set(
        clashPairs(index, seo.rules)
          .filter((p) => p.kind === 'same' && !p.fine)
          .flatMap((p) => [p.a.id, p.b.id]),
      ),
    [index, seo.rules],
  );
  return (
    <>
      <div
        role="tablist"
        aria-label="Pages"
        className="flex gap-4 overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white px-4"
      >
        {TABS.map(([key, name]) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`desk-tab-${key}`}
            aria-selected={tab === key}
            aria-controls={`desk-${key}`}
            onClick={() => setTab(key)}
            className="shrink-0 cursor-pointer border-0 border-b-2 border-solid border-transparent bg-transparent px-0.5 pt-3 pb-2.5 text-[13.5px] font-semibold text-[#64748B] aria-selected:border-[#0C8226] aria-selected:text-[#062347]"
          >
            {name}
          </button>
        ))}
      </div>
      {/* They stay, so that nothing typed in the rules is lost by looking at the list. */}
      {TABS.map(([key]) => (
        <div
          key={key}
          role="tabpanel"
          id={`desk-${key}`}
          aria-labelledby={`desk-tab-${key}`}
          hidden={tab !== key}
        >
          {key === 'all' ? (
            <PageList rows={rows} same={same} admin={admin} />
          ) : key === 'map' ? (
            <KeywordMap index={index} rules={seo.rules} onIndex={setIndex} />
          ) : (
            <RulesForm rules={seo.rules} admin={admin} />
          )}
        </div>
      ))}
    </>
  );
}
