'use client';

import { useMemo, useState } from 'react';
import type { Doc } from '@/lib/blog-content';
import type { PageData, PageLink } from '@/lib/custom-page';
import type { OwnMeta } from '@/lib/meta-text';
import { moved } from '@/lib/moves';
import { aiChecks, type AiCheck } from '@/lib/page-checks';
import type { PageEditorOptions } from '@/lib/page-editor-data';
import type { LeadsHere } from '@/lib/page-links';
import {
  checkPage,
  verdict,
  verdictWords,
  withPair,
  type Check,
  type OkPair,
  type SeoIndex,
  type Verdict,
} from '@/lib/page-seo';
import {
  aboutPage,
  aboutSite,
  wordsOfPage,
  wordsOfSite,
  type PageWords,
  type Spot,
} from '@/lib/page-words';
import type { SeoBase } from '@/lib/seo-index';
import type { SeoRules } from '@/lib/seo-rules';
import type { SiteData, SiteSpec } from '@/lib/site-edit';
import { rowAct } from '../kit';

/** What the checks make of the page on screen, for every tab that shows some of it. */
export type Desk = {
  words: PageWords;
  rules: SeoRules;
  index: SeoIndex;
  /** The pages above it, nearest first. */
  above: string[];
  leads: LeadsHere[];
  checks: Check[];
  ai: AiCheck[];
  verdict: Verdict;
  /** Opens the field a check is about. */
  fix: (at: Spot) => void;
  setPair: (pair: OkPair, fine: boolean) => void;
};

export function useDesk({
  base,
  words,
  above,
  leads,
  countLeads,
  fix,
}: {
  base: SeoBase;
  words: PageWords;
  above: string[];
  leads: LeadsHere[];
  /** A page made here can stand where nothing leads to; the website's own pages do not. */
  countLeads: boolean;
  fix: (at: Spot) => void;
}): Desk {
  const [index, setIndex] = useState(base.index);
  const { rules } = base;
  const into = countLeads ? leads.filter((l) => l.live).length : null;
  // The list is made anew on every key press; what is in it seldom changes.
  const over = above.join(' ');
  const found = useMemo(() => {
    const checks = checkPage(words, rules, index, { above: over ? over.split(' ') : [], into });
    return { checks, ai: aiChecks(words, rules, index, into), verdict: verdict(checks) };
  }, [words, rules, index, over, into]);
  return {
    words,
    rules,
    index,
    above,
    leads,
    ...found,
    fix,
    setPair: (pair, fine) => setIndex((i) => withPair(i, pair, fine)),
  };
}

type Around = Pick<PageEditorOptions, 'pages' | 'frame' | 'brand'>;
/** Where a link leads now; one to a page that is not live leads nowhere. */
const linkNow =
  ({ pages, frame }: Around) =>
  (l: PageLink): string => {
    if (!l.page_id) return moved(l.href, frame.moves);
    const to = pages.find((p) => p.id === l.page_id);
    return to && !to.draft ? to.path : '';
  };

/** A page made here as the checks read it; `content` is its text made safe to draw. */
export const usePageWords = (
  page: PageData,
  content: Doc,
  id: string,
  path: string,
  options: Around,
) =>
  useMemo(
    () =>
      wordsOfPage(
        { ...page, content },
        aboutPage(
          { ...page, content },
          { id, path, brand: options.brand, hrefOf: linkNow(options) },
        ),
      ),
    [page, content, id, path, options],
  );
export const useSiteWords = (
  spec: SiteSpec,
  data: SiteData,
  own: OwnMeta,
  path: string,
  options: Around,
) =>
  useMemo(
    () =>
      wordsOfSite(
        spec,
        data,
        aboutSite(spec, data, own, { path, brand: options.brand, hrefOf: linkNow(options) }),
      ),
    [spec, data, own, path, options],
  );

const LEVEL = {
  bad: { mark: '✕', cls: 'bg-[#FEE2E2] text-[#991B1B]', say: 'To fix:' },
  warn: { mark: '!', cls: 'bg-[#FEF3C7] text-[#92400E]', say: 'To improve:' },
  ok: { mark: '✓', cls: 'bg-[#DCFCE7] text-[#166534]', say: 'Fine:' },
} as const;

/** One line of a check: what it found, and the way to the field. */
export function CheckLine({
  level,
  children,
  onFix,
  name,
}: {
  level: keyof typeof LEVEL;
  children: React.ReactNode;
  onFix?: () => void;
  /** What "Fix" is about, for a screen reader. */
  name?: string;
}) {
  const l = LEVEL[level];
  return (
    <li className="flex items-start gap-2.5 py-2 text-[13.5px]">
      <span
        aria-hidden
        className={`mt-px flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${l.cls}`}
      >
        {l.mark}
      </span>
      <span className="min-w-0 flex-1 break-words text-[#334155]">
        <span className="sr-only">{l.say} </span>
        {children}
      </span>
      {onFix ? (
        <button type="button" className={rowAct.ok} onClick={onFix} aria-label={`Fix: ${name}`}>
          Fix
        </button>
      ) : null}
    </li>
  );
}

const sorted = (checks: Check[]) =>
  [...checks].sort((a, b) => Number(a.level === 'warn') - Number(b.level === 'warn'));

/** What is wrong first, the worst on top; what is fine is folded away. */
export function CheckList({ checks, fix }: { checks: Check[]; fix: Desk['fix'] }) {
  const open = sorted(checks.filter((c) => c.level !== 'ok'));
  const fine = checks.filter((c) => c.level === 'ok');
  return (
    <>
      {open.length ? (
        <ul className="m-0 list-none divide-y divide-[#EEF2F7] p-0">
          {open.map((c) => (
            <CheckLine
              key={c.key}
              level={c.level}
              name={c.text}
              onFix={c.at ? () => fix(c.at!) : undefined}
            >
              {c.text}
            </CheckLine>
          ))}
        </ul>
      ) : null}
      {fine.length ? (
        <details open={!open.length || undefined}>
          <summary className="cursor-pointer text-[13px] font-semibold text-[#1884E7]">
            {fine.length} {fine.length === 1 ? 'thing is' : 'things are'} fine
          </summary>
          <ul className="m-0 mt-1 list-none p-0">
            {fine.map((c) => (
              <CheckLine key={c.key} level="ok">
                {c.text}
              </CheckLine>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}

const BADGE = {
  bad: 'bg-[#FEE2E2] text-[#991B1B]',
  warn: 'bg-[#FEF3C7] text-[#92400E]',
  ok: 'bg-[#DCFCE7] text-[#166534]',
  off: 'bg-[#F1F5F9] text-[#475569]',
} as const;

/** How a page stands for search engines, in two or three words. */
export function SeoBadge({ verdict: v, onClick }: { verdict: Verdict; onClick?: () => void }) {
  const { tone, text } = verdictWords(v);
  const cls = `inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${BADGE[tone]}`;
  return onClick ? (
    <button
      type="button"
      className={`${cls} cursor-pointer border-0 hover:underline`}
      onClick={onClick}
    >
      {text}
    </button>
  ) : (
    <span className={cls}>{text}</span>
  );
}
