'use client';

import { useState, useTransition } from 'react';
import type { HeaderPlace } from '@/lib/custom-page';
import {
  addOldAddress,
  moveHeaderLink,
  removeOldAddress,
  type OldAddress,
} from '@/lib/custom-page-actions';
import { flatten, type NavItem } from '@/lib/nav-tree';
import { FormField, Section, SwitchField, btn, inputCls, rowAct, selectCls } from '../kit';
import { toast } from '../toaster';
import { HeaderLine, Warn } from './shared';
import { fieldId, type TabProps } from './types';

/** Where the page is linked from, and which addresses lead to it. */
export function MenuTab(props: TabProps & { oldAddresses: OldAddress[] }) {
  const { id, page, change, options, tree, nav, header, path } = props;
  const { design } = page;
  const inside = Boolean(page.parent_id || page.parent_path);
  const parentName =
    tree.find((p) => p.id === page.parent_id)?.title ??
    options.site.find((s) => s.route === page.parent_path)?.name;
  const above = header.filter(
    (r) =>
      !r.parent_id &&
      r.page_id !== id &&
      r.url !== '/' &&
      // Its main page's link is offered as "Under its main page".
      (r.id === page.header_under ||
        !(page.parent_id ? r.page_id === page.parent_id : r.url === page.parent_path)),
  );
  const place = page.header_place === 'link' ? page.header_under : page.header_place;

  return (
    <>
      <Section title="On this page" bodyClassName="flex flex-col gap-2 px-5 pt-3 pb-4">
        <SwitchField
          label="Show the website menu at the top"
          checked={design.menu}
          onChange={(menu) => change({ design: { ...design, menu } })}
        />
        <SwitchField
          label="Show the website footer"
          checked={design.footer}
          onChange={(footer) => change({ design: { ...design, footer } })}
        />
      </Section>

      <Section
        title="Link to this page"
        description="Visitors see the link once the page is published. A draft takes it out by itself."
        bodyClassName="flex flex-col gap-4 px-5 pt-[18px] pb-5"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Link in the header" htmlFor={fieldId('header_place')}>
            <select
              id={fieldId('header_place')}
              value={place}
              onChange={(e) => {
                const v = e.target.value;
                const link = above.some((r) => r.id === v);
                change({
                  header_place: link ? 'link' : (v as HeaderPlace),
                  header_under: link ? v : '',
                });
              }}
              className={selectCls}
            >
              <option value="none">Do not show</option>
              <option value="own">As its own link</option>
              {inside ? <option value="parent">Under its main page, {parentName}</option> : null}
              {above.map((r) => (
                <option key={r.id} value={r.id}>
                  Under {r.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Link in the footer" htmlFor={fieldId('footer_place')}>
            <select
              id={fieldId('footer_place')}
              value={page.footer_place}
              onChange={(e) => change({ footer_place: e.target.value as typeof page.footer_place })}
              className={selectCls}
            >
              <option value="">Do not add</option>
              {options.footer.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.heading}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        <HeaderLine {...props} />
        {page.header_place !== 'none' || page.footer_place ? (
          <FormField
            label="Name in the menu"
            htmlFor={fieldId('header_label')}
            help="Leave empty to use the page title. A short name keeps the header on one line."
          >
            <input
              id={fieldId('header_label')}
              value={page.header_label}
              maxLength={60}
              placeholder={page.title}
              onChange={(e) => change({ header_label: e.target.value })}
              className={inputCls}
            />
          </FormField>
        ) : null}
      </Section>

      <Order nav={nav} isMine={(x) => x.page_id === id} />
      <OldAddresses {...props} admin={options.admin} />

      <Section
        title="Send this page elsewhere"
        description="Leave it empty and the page opens. With an address here, visitors go straight there instead."
        bodyClassName="grid gap-4 px-5 pt-[18px] pb-5 sm:grid-cols-2"
      >
        <FormField label="Address" htmlFor={fieldId('redirect')}>
          <input
            id={fieldId('redirect')}
            value={page.redirect_to}
            maxLength={1000}
            placeholder="/seo-services"
            onChange={(e) => change({ redirect_to: e.target.value.trim() })}
            className={inputCls}
          />
        </FormField>
        <FormField label="Redirect type" htmlFor={fieldId('redirect-code')}>
          <select
            id={fieldId('redirect-code')}
            value={page.redirect_code}
            disabled={!page.redirect_to}
            onChange={(e) => change({ redirect_code: e.target.value === '302' ? 302 : 301 })}
            className={selectCls}
          >
            <option value={301}>Permanent (301)</option>
            <option value={302}>For now (302)</option>
          </select>
        </FormField>
        {page.redirect_to ? (
          <div className="sm:col-span-2">
            <Warn>
              Nobody can read {path} while this is set: it opens {page.redirect_to} instead.
            </Warn>
          </div>
        ) : null}
      </Section>
    </>
  );
}

/** Every link of the header in order. The arrows save at once. */
export function Order({
  nav,
  isMine,
}: {
  nav: NavItem[];
  /** Whether a link is the one of the page being edited. */
  isMine: (item: NavItem) => boolean;
}) {
  const [busy, start] = useTransition();
  const movable = nav.filter((x) => x.id);
  const move = (item: NavItem, dir: 'up' | 'down') =>
    start(async () => {
      const r = await moveHeaderLink(item.id!, dir).catch(() => null);
      if (!r) toast('The link could not be moved. Try again.', { tone: 'error' });
      else toast(r.ok ? r.message : r.error, { tone: r.ok ? 'ok' : 'error' });
    });
  return (
    <Section
      title="Order of links in the header"
      description="The arrows change the live header at once. Links that do not fit on one line go under “More”. The phone menu has its own order in Menus."
      bodyClassName="p-0"
    >
      <ol className="m-0 list-none divide-y divide-[#EEF2F7] p-0">
        {nav.map((item, i) => {
          const under = flatten(item.children);
          const at = movable.indexOf(item);
          const mine = isMine(item);
          return (
            <li key={item.id || `${item.url}${i}`} className="px-5 py-2.5 text-[13.5px]">
              <div className="flex items-center gap-2">
                <span
                  className={`min-w-0 flex-1 truncate ${mine ? 'font-bold text-[#0C6B1F]' : 'font-semibold text-[#062347]'}`}
                >
                  {item.label}
                  {item.draft ? <DraftNote /> : null}
                </span>
                {item.id ? (
                  <>
                    <button
                      type="button"
                      aria-label={`Move ${item.label} up`}
                      disabled={busy || at === 0}
                      className={rowAct.base}
                      onClick={() => move(item, 'up')}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${item.label} down`}
                      disabled={busy || at === movable.length - 1}
                      className={rowAct.base}
                      onClick={() => move(item, 'down')}
                    >
                      ↓
                    </button>
                  </>
                ) : (
                  <span className="text-[12px] text-[#64748B]">
                    {mine ? 'Save the page to move it' : i === 0 ? 'always first' : 'always last'}
                  </span>
                )}
              </div>
              {under.length ? (
                <ul className="m-0 mt-1 list-none p-0 text-[13px] text-[#475569]">
                  {under.map(({ item: c, depth }, k) => (
                    <li
                      key={k}
                      style={{ paddingLeft: 14 + depth * 14 }}
                      className={isMine(c) ? 'font-bold text-[#0C6B1F]' : undefined}
                    >
                      ↳ {c.label}
                      {c.draft ? <DraftNote /> : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

const DraftNote = () => (
  <span className="ml-1.5 rounded bg-[#F1F5F9] px-1.5 py-px text-[11px] font-semibold text-[#475569]">
    Draft
  </span>
);

export function OldAddresses({
  id,
  path,
  admin,
  oldAddresses,
}: {
  /** A page made here, or the route of a page of the website. */
  id: string;
  path: string;
  admin: boolean;
  oldAddresses: OldAddress[];
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, start] = useTransition();
  const saved = id !== 'new';

  const add = () =>
    start(async () => {
      setError('');
      const r = await addOldAddress(id, value).catch(() => null);
      if (r?.ok) {
        setValue('');
        toast(`${r.address.source} opens this page now.`);
      } else setError(r?.error ?? 'It could not be saved. Try again.');
    });
  const remove = (a: OldAddress) =>
    start(async () => {
      const r = await removeOldAddress(a.id).catch(() => null);
      if (r?.ok) toast(`${a.source} no longer opens this page.`);
      else toast(r?.error ?? 'It could not be removed. Try again.', { tone: 'error' });
    });

  return (
    <Section
      title="Old addresses that open this page"
      description="Each one is saved at once, and is in Redirects too. When you change the address of a live page, its old one is added here by itself."
      bodyClassName="flex flex-col gap-3 px-5 pt-[18px] pb-5"
    >
      {oldAddresses.length ? (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {oldAddresses.map((a) => (
            <li key={a.id} className="flex items-center gap-2 text-[13.5px]">
              <code className="min-w-0 flex-1 truncate">{a.source}</code>
              <span className="text-[12px] text-[#64748B]">
                opened {a.hits} time{a.hits === 1 ? '' : 's'}
              </span>
              {admin ? (
                <button
                  type="button"
                  aria-label={`Remove ${a.source}`}
                  disabled={busy}
                  className={rowAct.bad}
                  onClick={() => remove(a)}
                >
                  ✕
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {!saved ? (
        <p className="m-0 text-[13px] text-[#64748B]">Save the page first, then add them here.</p>
      ) : admin ? (
        <div className="flex gap-2">
          <input
            aria-label="Old address"
            value={value}
            maxLength={500}
            placeholder="/old-page"
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && value.trim()) add();
            }}
            className={inputCls}
          />
          <button
            type="button"
            disabled={busy || !value.trim()}
            className={btn.secondary}
            onClick={add}
          >
            Add
          </button>
        </div>
      ) : (
        <p className="m-0 text-[13px] text-[#64748B]">An admin can add old addresses here.</p>
      )}
      {error ? (
        <p role="alert" className="m-0 text-[13px] font-semibold text-[#B91C1C]">
          {error}
        </p>
      ) : null}
      {saved && oldAddresses.some((a) => a.source === path) ? (
        <Warn>The new address of this page is in the list. That rule goes when you save.</Warn>
      ) : null}
    </Section>
  );
}
