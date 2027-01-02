'use client';

import { useState } from 'react';
import { has, repeated } from '@/lib/keywords';
import { clashes, countKeyword, type Clash, type IndexPage } from '@/lib/page-seo';
import { keywordsFine } from '@/lib/seo-page-actions';
import { FormField, Section, SwitchField, inputCls, rowAct } from '../kit';
import { toast } from '../toaster';
import { CheckLine, type Desk } from './desk';
import { fieldId } from './types';

const many = (n: number) => `${n} time${n === 1 ? '' : 's'}`;
const split = (t: string) =>
  t
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
const cell = 'border-b border-[#EEF2F7] py-1.5 text-left font-normal';

/** What people type into Google to find this page, and what the page does with it. */
export function KeywordsTab({
  desk,
  keyword,
  others,
  change,
  saved,
  mark,
  onMark,
  onMerge,
}: {
  desk: Desk;
  keyword: string;
  others: string[];
  change: (k: { focus_keyword?: string; other_keywords?: string[] }) => void;
  /** It has been saved once, so other pages can know of it. */
  saved: boolean;
  mark: boolean;
  onMark: (on: boolean) => void;
  /** Sends this page's visitors to the other one; null where the page has to stay. */
  onMerge: ((to: IndexPage) => void) | null;
}) {
  const { words, rules, index, above, checks, fix } = desk;
  const [typed, setTyped] = useState(others.join(', '));
  // Put back or pasted from elsewhere, so what was typed here is no longer it.
  const list = split(typed).join() === others.join() ? typed : others.join(', ');

  const count = words.keyword ? countKeyword(words, rules) : null;
  const wrong = checks.filter((c) => c.keyword && c.level !== 'ok');
  const same = clashes({ id: words.id, keyword: words.keyword, above }, index, rules);
  const most = repeated(words.pieces.map((p) => p.text));
  const total = countKeyword(words, rules, '').words;

  return (
    <>
      <Section
        title="Focus keyword"
        description="What people type into Google to find this page. One page, one keyword."
        bodyClassName="flex flex-col gap-4 px-5 pt-[18px] pb-5"
      >
        <FormField label="Keyword" htmlFor={fieldId('focus_keyword')}>
          <input
            id={fieldId('focus_keyword')}
            value={keyword}
            maxLength={100}
            placeholder="seo services for restaurants"
            onChange={(e) => change({ focus_keyword: e.target.value })}
            className={inputCls}
          />
        </FormField>
        {count ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-[#F8FAFC] px-4 py-3">
            <span className="font-display text-[34px] leading-none font-bold text-[#062347]">
              {count.total}
            </span>
            <p className="m-0 min-w-0 flex-1 basis-52 text-[13.5px] text-[#334155]">
              {count.total === 1 ? 'time' : 'times'} “{count.core}” in the {count.words} words of
              this page: {count.per100.toFixed(1)} in every 100 words.{' '}
              <b
                className={`font-semibold ${count.tooMany || !count.total ? 'text-[#B45309]' : 'text-[#166534]'}`}
              >
                {count.tooMany
                  ? `Too often. Our limit is ${rules.per100}.`
                  : !count.total
                    ? 'Not on the page yet.'
                    : count.per100 > rules.per100
                      ? 'Fine on a page this short.'
                      : 'Not too often.'}
              </b>
            </p>
          </div>
        ) : (
          <p className="m-0 text-[13.5px] text-[#64748B]">
            Write the keyword and you see at once how often it stands on the page, and where.
          </p>
        )}
        <SwitchField
          label="Show the keyword on the page"
          help="Coloured in the preview beside this tab. Never on the live page."
          checked={mark}
          onChange={onMark}
        />
      </Section>

      {count ? (
        <Section title="Where it is" bodyClassName="px-5 pt-3 pb-5">
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="text-[12px] text-[#64748B]">
                <th className={cell}>Place</th>
                <th className={`${cell} w-20`}>Times</th>
                <th className={`${cell} w-24`}>
                  <span className="sr-only">Is that good?</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                ...count.key,
                ...count.places.map((p) => ({
                  name: p.name,
                  count: p.count,
                  there: p.place === 'h1' ? has(words.h1, words.keyword) : null,
                })),
              ].map((p) => (
                <tr key={p.name}>
                  <td className={cell}>{p.name}</td>
                  <td className={cell}>{p.count}</td>
                  <td
                    className={`${cell} font-semibold ${p.there ? 'text-[#166534]' : 'text-[#92400E]'}`}
                  >
                    {p.there === null ? '' : p.there ? '✓' : '! missing'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {count.key.some((k) => k.there && !k.count) ? (
            <p className="mt-2 mb-0 text-[12.5px] text-[#64748B]">
              ✓ with 0 times: all its words are there, in another order.
            </p>
          ) : null}
        </Section>
      ) : null}

      {words.keyword ? (
        <Section title="Keyword in the wrong place" bodyClassName="px-5 pt-2 pb-4">
          {wrong.length ? (
            <ul className="m-0 list-none divide-y divide-[#EEF2F7] p-0">
              {wrong.map((c) => (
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
          ) : (
            <ul className="m-0 list-none p-0">
              <CheckLine level="ok">Nothing wrong: it is where it belongs.</CheckLine>
            </ul>
          )}
        </Section>
      ) : null}

      <div id={fieldId('same')} tabIndex={-1} className="outline-none">
        <Section
          title="Same keyword on another page"
          description="Two pages for one keyword take visitors from each other, because Google has to choose."
          bodyClassName="px-5 pt-2 pb-4"
        >
          <ul className="m-0 list-none divide-y divide-[#EEF2F7] p-0">
            {same.map((c) => (
              <SamePage
                key={c.page.id}
                clash={c}
                desk={desk}
                saved={saved}
                onMerge={c.kind === 'same' ? onMerge : null}
              />
            ))}
            {same.length ? null : (
              <CheckLine level="ok">
                {words.keyword
                  ? 'No other page has this keyword.'
                  : 'No keyword yet, so there is nothing to compare.'}
              </CheckLine>
            )}
          </ul>
          {same.some((c) => !c.fine) ? (
            <p className="mt-2 mb-0 text-[12.5px] text-[#64748B]">
              Three ways out: give this page another keyword; make one page of the two, and the old
              address leads to the one that stays; or say “It is fine” when each has its own job.
            </p>
          ) : null}
        </Section>
      </div>

      <Section title="Other keywords" bodyClassName="flex flex-col gap-3 px-5 pt-[18px] pb-5">
        <FormField
          label="Other keywords, optional"
          htmlFor={fieldId('other_keywords')}
          help="With a comma between them, 20 at most."
        >
          <input
            id={fieldId('other_keywords')}
            value={list}
            maxLength={1500}
            placeholder="restaurant marketing, local seo for cafes"
            onChange={(e) => {
              setTyped(e.target.value);
              change({ other_keywords: split(e.target.value) });
            }}
            className={inputCls}
          />
        </FormField>
        {others.length ? (
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0 text-[13px]">
            {others.map((k, i) => {
              const n = countKeyword(words, rules, k).total;
              return (
                <li key={`${k}-${i}`} className="rounded-full bg-[#F1F5F9] px-3 py-1">
                  {k}:{' '}
                  <b className={`font-semibold ${n ? 'text-[#062347]' : 'text-[#B45309]'}`}>
                    {many(n)}
                  </b>
                </li>
              );
            })}
          </ul>
        ) : null}
      </Section>

      <Section
        title="Words this page says most"
        description="If these are not about the keyword, the page is about something else."
        bodyClassName="px-5 pt-3 pb-5"
      >
        {most.length ? (
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="text-[12px] text-[#64748B]">
                <th className={cell}>Words</th>
                <th className={`${cell} w-20`}>Times</th>
                <th className={`${cell} w-28`}>In 100 words</th>
              </tr>
            </thead>
            <tbody>
              {most.map((m) => (
                <tr key={m.words}>
                  <td className={cell}>{m.words}</td>
                  <td className={cell}>{m.count}</td>
                  <td className={cell}>{((m.count / total) * 100).toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="m-0 text-[13px] text-[#64748B]">No words stand here more than twice yet.</p>
        )}
      </Section>
    </>
  );
}

function SamePage({
  clash: { page, kind, fine },
  desk,
  saved,
  onMerge,
}: {
  clash: Clash;
  desk: Desk;
  saved: boolean;
  onMerge: ((to: IndexPage) => void) | null;
}) {
  const [busy, setBusy] = useState(false);
  const { words } = desk;
  async function say(ok: boolean) {
    setBusy(true);
    const two = [words, page].map(({ id, keyword }) => ({ id, keyword }));
    const r = await keywordsFine(two[0], two[1], ok).catch(() => null);
    setBusy(false);
    if (r?.ok) desk.setPair(r.pair, ok);
    else toast(r?.error ?? 'That did not work. Try again.', { tone: 'error' });
  }
  return (
    <CheckLine level={fine ? 'ok' : kind === 'same' ? 'bad' : 'warn'}>
      <b className="font-semibold text-[#062347]">{page.name}</b>{' '}
      <span className="text-[#64748B]">
        {page.kind === 'post' ? 'Blog post, ' : ''}
        {page.path}: keyword “{page.keyword}”
        {page.times === null ? '' : `, ${many(page.times)} there`}.{' '}
        {fine
          ? 'You said this is fine.'
          : kind === 'same'
            ? 'Both pages aim at the same words.'
            : 'Nearly the same words.'}
      </span>
      <span className="mt-1 flex flex-wrap gap-1">
        <a
          href={page.edit}
          target="_blank"
          rel="noopener"
          className={`${rowAct.base} hover:no-underline`}
        >
          Open ↗
        </a>
        {saved ? (
          <button type="button" disabled={busy} className={rowAct.ok} onClick={() => say(!fine)}>
            {fine ? 'Check it again' : 'It is fine'}
          </button>
        ) : null}
        {onMerge && !fine ? (
          <button type="button" className={rowAct.base} onClick={() => onMerge(page)}>
            Merge into it
          </button>
        ) : null}
      </span>
    </CheckLine>
  );
}
