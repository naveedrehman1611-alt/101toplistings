'use client';

import { useState } from 'react';
import { inlineText, shownContent, walk } from '@/lib/blog-content';
import { phrase, type PageLink } from '@/lib/custom-page';
import { safeHref } from '@/components/markdown';
import { flatten } from '@/lib/nav-tree';
import type { PageEditorOptions } from '@/lib/page-editor-data';
import type { PageListItem } from '@/lib/page-tree';
import { FormField, Section, SwitchField, btn, inputCls, rowAct, selectCls } from '../kit';
import { Warn } from './shared';
import { fieldId, type TabProps } from './types';

const OTHER = 'other';

/** The links laid on words of a page, and the box that adds one. */
export function LinkList({
  self,
  links,
  onChange,
  onPage,
  options,
  tree,
}: {
  /** The page itself, which cannot lead to itself. */
  self: { id: string; paths: string[] };
  links: PageLink[];
  onChange: (links: PageLink[]) => void;
  /** Whether these words stand in the text of the page, where a link can go. */
  onPage: (words: string) => boolean;
  options: Pick<PageEditorOptions, 'linkChoices'>;
  tree: PageListItem[];
}) {
  const [text, setText] = useState('');
  const [to, setTo] = useState('');
  const [href, setHref] = useState('');
  const [error, setError] = useState('');

  const named = new Map(options.linkChoices.flatMap((g) => g.pages.map((p) => [p.href, p.label])));
  const target = (l: PageLink) => {
    const p = tree.find((x) => x.id === l.page_id);
    if (l.page_id) return p ? `${p.title}, ${p.path}` : 'a page that was deleted';
    return named.has(l.href) ? `${named.get(l.href)}, ${l.href}` : l.href;
  };
  const draft = (l: PageLink) => tree.find((x) => x.id === l.page_id)?.draft === true;

  function add() {
    const words = text.trim().replace(/\s+/g, ' ');
    const own = tree.find((p) => p.id === to);
    const address = own ? '' : (safeHref(to === OTHER ? href : to) ?? '');
    if (!words) return setError('Write the words that become the link.');
    if (!own && !address) return setError('Choose the page to link to.');
    if (own?.id === self.id || self.paths.includes(address))
      return setError('That is this page itself.');
    if (links.some((l) => (own ? l.page_id === own.id : l.href === address))) {
      return setError('This page already links there. One link to a page is enough.');
    }
    setError('');
    onChange([...links, { text: words, page_id: own?.id ?? '', href: address }]);
    setText('');
    setTo('');
    setHref('');
  }

  return (
    <Section
      title="Links from this page"
      description="The words are linked where they first stand in the text. Headings and buttons stay as they are."
      bodyClassName="flex flex-col gap-4 px-5 pt-[18px] pb-5"
    >
      {links.length ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {links.map((l, i) => (
            <li key={`${l.page_id}${l.href}`} className="rounded-lg border border-[#E2E8F0] p-3">
              <div className="flex items-start gap-2 text-[13.5px]">
                <span className="min-w-0 flex-1 break-words">
                  <b className="font-semibold text-[#062347]">{l.text}</b>
                  <span className="text-[#64748B]"> → {target(l)}</span>
                </span>
                <button
                  type="button"
                  aria-label={`Remove the link on ${l.text}`}
                  className={rowAct.bad}
                  onClick={() => onChange(links.filter((_, k) => k !== i))}
                >
                  ✕
                </button>
              </div>
              {onPage(l.text) ? null : (
                <Warn>
                  These words are not in the text of the page, so the link does not show. Write them
                  in the Content tab.
                </Warn>
              )}
              {draft(l) ? (
                <Warn>That page is a draft. The words stay plain text until it is live.</Warn>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-[13px] text-[#64748B]">
          No links yet. Two or more to related pages help visitors and Google.
        </p>
      )}

      <div className="flex flex-col gap-3 rounded-lg bg-[#F8FAFC] p-4">
        <FormField label="Words on the page" htmlFor={fieldId('link-text')}>
          <input
            id={fieldId('link-text')}
            value={text}
            maxLength={160}
            placeholder="SEO for restaurants"
            onChange={(e) => setText(e.target.value)}
            className={inputCls}
          />
          {text.trim() && !onPage(text) ? (
            <Warn>These words are not in the text of the page yet.</Warn>
          ) : null}
        </FormField>
        <FormField label="Page to link to" htmlFor={fieldId('link-to')}>
          <select
            id={fieldId('link-to')}
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className={selectCls}
          >
            <option value="">Choose a page</option>
            <option value={OTHER}>Another address…</option>
            {tree.length > 1 ? (
              <optgroup label="My pages">
                {tree
                  .filter((p) => p.id !== self.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                      {p.draft ? ' (draft)' : ''}
                    </option>
                  ))}
              </optgroup>
            ) : null}
            {options.linkChoices
              .filter((g) => g.group !== 'My pages')
              .map((g) => (
                <optgroup key={g.group} label={g.group}>
                  {g.pages.map((p) => (
                    <option key={p.href} value={p.href}>
                      {p.label}
                    </option>
                  ))}
                </optgroup>
              ))}
          </select>
        </FormField>
        {to === OTHER ? (
          <FormField label="Address" htmlFor={fieldId('link-href')}>
            <input
              id={fieldId('link-href')}
              value={href}
              maxLength={500}
              placeholder="/blog/my-post or https://example.com"
              onChange={(e) => setHref(e.target.value)}
              className={inputCls}
            />
          </FormField>
        ) : null}
        {error ? (
          <p role="alert" className="m-0 text-[13px] font-semibold text-[#B91C1C]">
            {error}
          </p>
        ) : null}
        <button type="button" className={`${btn.primary} self-start`} onClick={add}>
          Add link
        </button>
      </div>
    </Section>
  );
}

/** Which words of this page lead to which page, and what leads here. */
export function LinksTab({ id, page, change, options, tree, path, nav, live }: TabProps) {
  const paragraphs = [...walk(shownContent(page.content))]
    .filter((b) => b.type === 'paragraph')
    .map(inlineText);
  const onPage = (words: string) => paragraphs.some((p) => phrase(words).test(p));

  const parent = tree.find((p) => p.id === page.parent_id);
  const parentName =
    parent?.title ?? options.site.find((s) => s.route === page.parent_path)?.name ?? '';
  const inHeader = flatten(nav).some((x) => x.item.page_id === id);
  const column = options.footer.find((f) => f.id === page.footer_place)?.heading;
  const from = [
    ...(inHeader ? [['Header', 'the menu on every page']] : []),
    ...(column ? [['Footer', column]] : []),
    ...(parentName && page.show_on_parent ? [[parentName, 'its card for this page']] : []),
    ...tree
      .filter((p) => p.parent_id === id)
      .map((p) => [p.title, `its breadcrumbs${p.draft ? ', once it is live' : ''}`]),
    ...options.pages
      .filter((p) => p.id !== id)
      .flatMap((p) =>
        p.links
          .filter((l) => l.page_id === id || l.href === path)
          .map((l) => [p.title, `the words “${l.text}”${p.draft ? ', once it is live' : ''}`]),
      ),
  ];

  return (
    <>
      <LinkList
        self={{ id, paths: [path] }}
        links={page.links}
        onChange={(links) => change({ links })}
        onPage={onPage}
        options={options}
        tree={tree}
      />

      <Section
        title="Links to this page"
        bodyClassName="flex flex-col gap-3 px-5 pt-[18px] pb-5 text-[13.5px]"
      >
        {from.length ? (
          <ul className="m-0 list-disc pl-5">
            {from.map(([name, where], i) => (
              <li key={i}>
                <b className="font-semibold text-[#062347]">{name}</b>
                <span className="text-[#64748B]">: {where}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Warn>
            No page leads here{live ? '' : ' once it is live'}. Put it in the header or the footer
            (Menu tab), or link to it from another page.
          </Warn>
        )}
        {parentName ? (
          <SwitchField
            label={`Show a card of this page on “${parentName}”`}
            checked={page.show_on_parent}
            onChange={(show_on_parent) => change({ show_on_parent })}
          />
        ) : null}
      </Section>
    </>
  );
}
