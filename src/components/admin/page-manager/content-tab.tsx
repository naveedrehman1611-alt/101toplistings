'use client';

import { useMemo } from 'react';
import type { BodyExtras } from '@/components/blog/post-body';
import type { Doc } from '@/lib/blog-content';
import { slugify } from '@/lib/form-data';
import { insideOf, pageTrail } from '@/lib/page-tree';
import { BlogEditor } from '../blog-editor/blog-editor';
import { FormField, Section, SwitchField, inputCls, rowAct, selectCls } from '../kit';
import { toast } from '../toaster';
import { HeroBox } from './hero-box';
import { Choice, HeaderLine, Warn, describePart } from './shared';
import { fieldId, type TabProps } from './types';

const same = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export function ContentTab(
  props: TabProps & { initial: Doc; extras: BodyExtras; onDoc: (doc: Doc) => void },
) {
  const { id, page, change, options, tree, path, known, editor, open, track } = props;
  const inside = Boolean(page.parent_id || page.parent_path);
  const place = page.parent_id || page.parent_path;
  const parent = tree.find((p) => p.id === page.parent_id);
  const trail = pageTrail(page, tree, (route) => options.site.find((s) => s.route === route));

  // A page cannot stand inside itself, nor inside a page that is inside it.
  const below = useMemo(() => new Set([id, ...insideOf(id, tree).map((p) => p.id)]), [id, tree]);
  const homes = tree.filter((p) => !below.has(p.id));

  const twin = useMemo(() => {
    if (!same(page.title) && !path) return null;
    const site = options.site.find(
      (s) => same(s.name) === same(page.title) || [s.route, s.path].includes(path),
    );
    const at = site?.path ?? site?.route;
    if (site && at) return { name: site.name, path: at, href: at };
    const own = tree.find(
      (p) => p.id !== id && ((page.title && same(p.title) === same(page.title)) || p.path === path),
    );
    return own ? { name: own.title, path: own.path, href: `/admin/pages/${own.id}` } : null;
  }, [page.title, path, options.site, tree, id]);

  function setPlace(value: string) {
    const uuid = tree.some((p) => p.id === value);
    const main = !value;
    change({
      parent_id: uuid ? value : '',
      parent_path: uuid ? '' : value,
      // A main page has a link of its own; one inside another stands under that.
      ...(page.header_place === 'own' && !main ? { header_place: 'parent' } : {}),
      ...(page.header_place === 'parent' && main ? { header_place: 'own' } : {}),
    });
  }

  function setKind(kind: 'page' | 'landing') {
    const on = kind === 'page';
    change({
      kind,
      design: { ...page.design, menu: on, footer: on },
      header_place: on ? (inside ? 'parent' : 'own') : 'none',
    });
  }

  const parts = page.content.content;
  return (
    <>
      <HeroBox hero={page.hero} onChange={(hero) => change({ hero })} track={track} />

      <Section title="Title and place" bodyClassName="flex flex-col gap-5 px-5 pt-[18px] pb-5">
        <FormField label="Page title (H1)" htmlFor={fieldId('title')} required>
          <input
            id={fieldId('title')}
            value={page.title}
            maxLength={200}
            placeholder="Restaurants Directory"
            onChange={(e) => change({ title: e.target.value })}
            className={inputCls}
          />
        </FormField>

        <div id={fieldId('place')} tabIndex={-1} className="flex flex-col gap-3 outline-none">
          <Choice
            name="place"
            label="Where does this page go?"
            value={inside ? 'inside' : 'main'}
            options={[
              {
                value: 'main',
                title: 'Main page',
                text: 'A page of its own. Other pages can be made inside it later.',
              },
              {
                value: 'inside',
                title: 'Inside another page',
                text: 'Inside a page that is already there, such as SEO Services.',
              },
            ]}
            onChange={(v) =>
              setPlace(
                v === 'main' ? '' : (homes.find((p) => !p.draft)?.id ?? options.site[0]?.route),
              )
            }
          />
          {inside ? (
            <>
              <FormField label="Main page" htmlFor={fieldId('parent')}>
                <select
                  id={fieldId('parent')}
                  value={place}
                  onChange={(e) => setPlace(e.target.value)}
                  className={selectCls}
                >
                  {homes.length ? (
                    <optgroup label="My pages">
                      {homes.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                          {p.draft ? ' (draft)' : ''}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                  <optgroup label="Website pages">
                    {options.site
                      .filter((s) => s.holds)
                      .map((s) => (
                        <option key={s.route} value={s.route}>
                          {s.name}
                        </option>
                      ))}
                  </optgroup>
                </select>
                {parent?.draft ? (
                  <Warn>
                    “{parent.title}” is a draft. Publish it first; until then this page can only be
                    saved as a draft.
                  </Warn>
                ) : null}
              </FormField>
              <SwitchField
                label="Show a card of this page on its main page"
                checked={page.show_on_parent}
                onChange={(show_on_parent) => change({ show_on_parent })}
              />
            </>
          ) : null}
        </div>

        <FormField
          label="Page address"
          htmlFor={fieldId('slug')}
          help={
            known
              ? 'If you change it, the old address opens the new one by itself.'
              : 'The last part only. It is made from the title until you write your own.'
          }
        >
          <input
            id={fieldId('slug')}
            value={page.slug}
            maxLength={80}
            placeholder={slugify(page.title) || 'restaurants-directory'}
            onChange={(e) =>
              change({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-') })
            }
            className={inputCls}
          />
        </FormField>

        <div className="rounded-lg bg-[#EFF4FF] px-3.5 py-3 text-[13px] text-[#334155]">
          <div className="font-semibold text-[#062347]">
            {inside ? 'This page is inside another page' : 'This is a main page'}
          </div>
          <div className="mt-1">{trail.map((t) => t.label).join(' › ')}</div>
          <div className="mt-1 break-all">
            {options.siteUrl.replace(/^https?:\/\//, '')}
            {path}
          </div>
        </div>
        {twin ? (
          <Warn>
            “{twin.name}” is already on the website at {twin.path}. Two pages on the same subject
            compete with each other in Google.{' '}
            <a href={twin.href} target="_blank" rel="noopener" className="font-semibold underline">
              Open that page ↗
            </a>
          </Warn>
        ) : null}

        <HeaderLine {...props} />

        <FormField label="Page type" htmlFor={fieldId('kind')}>
          <select
            id={fieldId('kind')}
            value={page.kind}
            onChange={(e) => setKind(e.target.value as 'page' | 'landing')}
            className={selectCls}
          >
            <option value="page">Normal page: website menu and footer on</option>
            <option value="landing">Landing page: website menu and footer off</option>
          </select>
        </FormField>
      </Section>

      <Section
        title="Parts of the page"
        description="Every part in order. Click one to go to it. To add a part, press + Block in the bar below, or type / in the text."
        bodyClassName="p-0"
      >
        {parts.length ? (
          <ol className="m-0 max-h-[300px] list-none divide-y divide-[#EEF2F7] overflow-y-auto p-0">
            {parts.map((b, i) => {
              const { kind, text } = describePart(b);
              const hidden = b.attrs?.hidden === true;
              if (b.type === 'paragraph' && !text) return null;
              return (
                <li key={i} className="flex items-center gap-1 py-1 pr-2 pl-4">
                  <button
                    type="button"
                    onClick={() =>
                      b.type === 'faq' ? open('faqs', `faq-${i}`) : editor.current?.goToBlock(i)
                    }
                    className={`min-w-0 flex-1 cursor-pointer truncate border-0 bg-transparent p-0 text-left text-[13px] text-[#475569] hover:text-[#0C8226] ${hidden ? 'line-through opacity-60' : ''}`}
                  >
                    <b className="mr-1.5 font-semibold text-[#062347]">{kind}</b>
                    {text}
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${kind} up`}
                    disabled={i === 0}
                    className={rowAct.base}
                    onClick={() => editor.current?.moveBlock(i, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${kind} down`}
                    disabled={i === parts.length - 1}
                    className={rowAct.base}
                    onClick={() => editor.current?.moveBlock(i, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-pressed={hidden}
                    aria-label={`${hidden ? 'Show' : 'Hide'} ${kind}`}
                    className={rowAct.base}
                    onClick={() => editor.current?.setBlock(i, { hidden: !hidden })}
                  >
                    {hidden ? 'Show' : 'Hide'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${kind}`}
                    className={rowAct.bad}
                    onClick={() => {
                      editor.current?.removeBlock(i);
                      toast(`${kind} removed.`, { undo: () => editor.current?.undo() });
                    }}
                  >
                    ✕
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="m-0 px-5 py-4 text-[13px] text-[#64748B]">Nothing yet. Start below.</p>
        )}
      </Section>

      <BlogEditor
        ref={editor}
        initial={props.initial}
        snippets={options.snippets}
        extras={props.extras}
        page={options.blocks}
        onChange={props.onDoc}
      />
    </>
  );
}
