'use client';

import { useState } from 'react';
import type { PageLink } from '@/lib/custom-page';
import { suggestLinks, type LinkPlace, type Mention } from '@/lib/interlinks';
import { core } from '@/lib/keywords';
import { findPlaces } from '@/lib/seo-page-actions';
import { Section, btn, rowAct } from '../kit';
import type { Desk } from './desk';
import { Warn } from './shared';

const SHOWN = 8;

function Place({ p }: { p: LinkPlace }) {
  return (
    <span className="mt-0.5 block text-[12.5px] break-words text-[#64748B]">
      {p.place}: {p.before}
      <mark className="bg-[#FEF3C7] px-0.5 font-semibold text-[#062347]">{p.words}</mark>
      {p.after}
    </span>
  );
}

/** Words that stand in the text already and name another page: one press makes them a link. */
export function LinkIdeas({
  desk,
  links,
  onAdd,
}: {
  desk: Desk;
  links: PageLink[];
  onAdd: (l: PageLink) => void;
}) {
  const [all, setAll] = useState(false);
  const found = suggestLinks(desk.words, links, desk.index, desk.above);
  const shown = all ? found : found.slice(0, SHOWN);
  return (
    <Section
      title="Suggested links"
      description="Words in this page’s text that name another page of the website."
      bodyClassName="flex flex-col gap-3 px-5 pt-3 pb-5"
    >
      {found.length ? (
        <ul className="m-0 list-none divide-y divide-[#EEF2F7] p-0">
          {shown.map((s) => (
            <li key={s.to.id} className="flex items-start gap-3 py-2.5 text-[13.5px]">
              <span className="min-w-0 flex-1">
                <b className="font-semibold text-[#062347]">{s.words}</b>
                <span className="text-[#64748B]">
                  {' '}
                  → {s.to.name}, {s.to.path}
                </span>
                <Place p={s} />
              </span>
              <button
                type="button"
                aria-label={`Add a link on ${s.words} to ${s.to.name}`}
                className={rowAct.ok}
                onClick={() =>
                  onAdd({
                    text: s.words.replace(/\s+/g, ' '),
                    ...(s.to.kind === 'mine'
                      ? { page_id: s.to.id, href: '' }
                      : { page_id: '', href: s.to.path }),
                  })
                }
              >
                Add link
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-[13px] text-[#64748B]">
          None now. Name a page of the website in the text, such as “local SEO”, and it is offered
          here.
        </p>
      )}
      {found.length > shown.length ? (
        <button
          type="button"
          className={`${btn.secondary} self-start`}
          onClick={() => setAll(true)}
        >
          Show all {found.length}
        </button>
      ) : null}
    </Section>
  );
}

/** The same the other way round: where other pages name this one. */
export function LinkPlaces({ desk }: { desk: Desk }) {
  const [state, setState] = useState<'idle' | 'busy' | { places: Mention[] } | { error: string }>(
    'idle',
  );
  const { words } = desk;
  const phrases = [words.name, core(words.keyword), ...words.others.map(core)].filter((p) =>
    /\S\s+\S/.test(p),
  );
  async function find() {
    setState('busy');
    const r = await findPlaces(words.id, words.path, phrases).catch(() => null);
    setState(r?.ok ? r : { error: r?.error ?? 'The search did not work. Try again.' });
  }
  return (
    <div className="flex flex-col gap-3">
      <div>
        <button
          type="button"
          disabled={state === 'busy' || !phrases.length}
          className={btn.secondary}
          onClick={find}
        >
          {state === 'busy' ? 'Looking…' : 'Find places on other pages'}
        </button>
        <p className="mt-1.5 mb-0 text-[12.5px] text-[#64748B]">
          {phrases.length
            ? `Looks for ${phrases.map((p) => `“${p}”`).join(', ')} in the texts of the other pages and the blog. It changes nothing there.`
            : 'Give the page a name or a keyword of two words or more first.'}
        </p>
      </div>
      {typeof state === 'object' ? (
        'error' in state ? (
          <Warn>{state.error}</Warn>
        ) : state.places.length ? (
          <ul className="m-0 list-none divide-y divide-[#EEF2F7] p-0" aria-live="polite">
            {state.places.map((p) => (
              <li key={p.path} className="flex items-start gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <b className="font-semibold text-[#062347]">{p.page}</b>
                  <span className="text-[#64748B]"> {p.path}</span>
                  <Place p={p} />
                </span>
                <a
                  href={p.edit.startsWith('/admin/pages/') ? `${p.edit}?tab=links` : p.edit}
                  target="_blank"
                  rel="noopener"
                  className={`${rowAct.ok} hover:no-underline`}
                >
                  Open ↗
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-[13px] text-[#64748B]" role="status">
            No other page names this one yet, or those that do link to it already.
          </p>
        )
      ) : null}
    </div>
  );
}
