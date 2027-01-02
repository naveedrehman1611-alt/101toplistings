'use client';

import { useState } from 'react';
import Link from 'next/link';
import { inlineText, shownContent, walk, type Block, type FaqItem } from '@/lib/blog-content';
import { phrase } from '@/lib/custom-page';
import { MAX_DESCRIPTION, MAX_TITLE, titleWithBrand, withoutBrandSuffix } from '@/lib/meta-text';
import { placeSitePage, siteNav } from '@/lib/nav-tree';
import { isHidden, newPartKey } from '@/lib/site-edit';
import type { LayoutItem } from '@/lib/site-layout';
import { linkTexts } from '@/lib/text-links';
import { FormField, Section, SwitchField, btn, inputCls, selectCls, textareaCls } from '../kit';
import { toast } from '../toaster';
import { FaqSection, PasteDialog, ShortAnswerFields, sameQuestion } from './faqs-tab';
import { LinkList } from './links-tab';
import { OldAddresses, Order } from './menu-tab';
import { Choice, Warn } from './shared';
import { TextFields, faqTexts } from './site-content-tab';
import type { SiteTabProps } from './site-types';
import { fieldId } from './types';

const hiddenPart = ({ spec, data }: SiteTabProps, key: string) => {
  const item = data.parts.find((i) => i.key === key);
  return Boolean(item && isHidden(spec, data, item));
};

// ---------------------------------------------------------------------------
// FAQs
// ---------------------------------------------------------------------------

/** The short answer, the page's own questions, and the FAQ sections made here. */
export function SiteFaqsTab(props: SiteTabProps & { close: (key: string) => void }) {
  const { spec, data, edit, page, anew, close } = props;
  const [paste, setPaste] = useState<null | 'new' | { key: string; at: number }>(null);
  const own = faqTexts(spec.parts);
  const added = data.parts.flatMap((item) =>
    item.removed
      ? []
      : (item.content?.content ?? []).flatMap((b, at) =>
          b.type === 'faq'
            ? [
                {
                  key: item.key,
                  at,
                  heading: String(b.attrs?.heading ?? ''),
                  items: (b.attrs?.items as FaqItem[] | undefined) ?? [],
                  hidden: item.hidden || b.attrs?.hidden === true,
                },
              ]
            : [],
        ),
  );

  const counts = new Map<string, number>();
  const ownQuestions = own.flatMap(({ t, list }) =>
    ((data.texts[t.id].data[list] as Record<string, string>[]) ?? []).map(
      (i) => i.question ?? i.q ?? '',
    ),
  );
  for (const q of [
    data.short_answer.question,
    ...ownQuestions,
    ...added.flatMap((s) => s.items.map((i) => i.question)),
  ]) {
    if (sameQuestion(q)) counts.set(sameQuestion(q), (counts.get(sameQuestion(q)) ?? 0) + 1);
  }
  const twice = (q: string) => (counts.get(sameQuestion(q)) ?? 0) > 1;

  /** The blocks of a part made here, changed from this tab: its writing screen starts again. */
  function blocks(key: string, change: (b: Block[]) => Block[]) {
    close(key);
    edit((d) => ({
      ...d,
      parts: d.parts.flatMap((i): LayoutItem[] => {
        if (i.key !== key || !i.content) return [i];
        const content = change(i.content.content);
        // Nothing left of it, so the part goes too.
        return content.length ? [{ ...i, content: { ...i.content, content } }] : [];
      }),
    }));
  }
  const attrs = (key: string, at: number, a: Record<string, unknown>) =>
    blocks(key, (all) => all.map((b, i) => (i === at ? { ...b, attrs: { ...b.attrs, ...a } } : b)));

  function add(items: FaqItem[]) {
    edit((d) => {
      const item: LayoutItem = {
        key: newPartKey(d.parts),
        hidden: false,
        content: { type: 'doc', content: [{ type: 'faq', attrs: { heading: 'FAQs', items } }] },
      };
      const parts = [...d.parts];
      // Under the page's own questions, else at the end.
      const after = parts.findLastIndex(
        (i) => own.some((o) => o.part.key === i.key) || i.content?.content[0]?.type === 'faq',
      );
      const end = parts.filter((i) => !i.removed).length;
      parts.splice(after < 0 ? end : after + 1, 0, item);
      return { ...d, parts };
    });
  }

  const total = ownQuestions.length + added.reduce((n, s) => n + s.items.length, 0);
  return (
    <>
      <ShortAnswerFields
        answer={data.short_answer}
        onChange={(short_answer) => edit((d) => ({ ...d, short_answer }))}
      />
      {own.map(({ part, t }) => (
        <Section
          key={t.id}
          title={`Questions of the page: ${part.label}`}
          description={
            hiddenPart(props, part.key)
              ? 'This part is hidden on the page. Show it in the Content tab.'
              : 'The same questions as in the Content tab.'
          }
          bodyClassName="px-5 pt-[18px] pb-5"
        >
          <TextFields
            t={t}
            data={data}
            edit={edit}
            media={page.media}
            anew={anew}
            titled={false}
            switchable={false}
            idPrefix="faq"
          />
        </Section>
      ))}
      <Section
        title="More FAQ sections"
        description={`${total} question${total === 1 ? '' : 's'} on the page in all. Add as many sections as you like; where each stands is set in the Content tab.`}
        bodyClassName="flex flex-col gap-5 px-5 pt-[18px] pb-5"
      >
        {added.map((s, n) => (
          <FaqSection
            key={`${s.key}-${s.at}`}
            n={n}
            id={fieldId(`faq-${s.key}`)}
            heading={s.heading}
            items={s.items}
            hidden={s.hidden}
            twice={twice}
            onHeading={(heading) => attrs(s.key, s.at, { heading })}
            onItems={(items) => attrs(s.key, s.at, { items })}
            onRemove={() => {
              const before = data;
              blocks(s.key, (all) => all.filter((_, i) => i !== s.at));
              toast('FAQ section removed.', { undo: () => edit(() => before, true) });
            }}
            onPaste={() => setPaste({ key: s.key, at: s.at })}
          />
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={btn.primary}
            onClick={() => add([{ question: '', answer: '' }])}
          >
            + Add FAQ section
          </button>
          <button type="button" className={btn.secondary} onClick={() => setPaste('new')}>
            Paste many questions
          </button>
        </div>
      </Section>
      {paste ? (
        <PasteDialog
          onCancel={() => setPaste(null)}
          onAdd={(items) => {
            const at = paste === 'new' ? null : paste;
            const section = at && added.find((s) => s.key === at.key && s.at === at.at);
            if (section) {
              const kept = section.items.filter((i) => i.question.trim() || i.answer.trim());
              attrs(section.key, section.at, { items: [...kept, ...items] });
            } else add(items);
            setPaste(null);
            toast(`Added ${items.length} question${items.length === 1 ? '' : 's'}.`);
          }}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Interlinks
// ---------------------------------------------------------------------------

export function SiteLinksTab(props: SiteTabProps) {
  const { spec, data, edit, page, options } = props;
  const values = Object.fromEntries(Object.entries(data.texts).map(([id, t]) => [id, t.data]));
  const texts = spec.parts
    .filter((p) => !hiddenPart(props, p.key))
    .flatMap((p) => p.texts)
    .filter((t) => !t.shared && (!t.hideable || data.texts[t.id].on))
    .map((t) => ({ id: t.id, fields: t.fields }));
  const written = data.parts
    .filter((i) => i.content && !i.hidden)
    .flatMap((i) => [...walk(shownContent(i.content!))])
    .filter((b) => b.type === 'paragraph')
    .map(inlineText);
  const onPage = (words: string) =>
    linkTexts(texts, values, [{ text: words, href: '/' }]).found.size > 0 ||
    written.some((p) => phrase(words).test(p));

  const from: [string, string][] = [
    ...(data.header.place === 'none'
      ? []
      : [['Header', 'the menu on every page'] as [string, string]]),
    ...page.from,
    ...options.pages.flatMap((p): [string, string][] => [
      ...(p.parent_path === spec.route
        ? [[p.title, `its breadcrumbs${p.draft ? ', once it is live' : ''}`] as [string, string]]
        : []),
      ...p.links
        .filter((l) => [spec.route, page.path].includes(l.href))
        .map((l): [string, string] => [
          p.title,
          `the words “${l.text}”${p.draft ? ', once it is live' : ''}`,
        ]),
    ]),
  ];
  return (
    <>
      <LinkList
        self={{ id: '', paths: [spec.route, page.path] }}
        links={data.links}
        onChange={(links) => edit((d) => ({ ...d, links }))}
        onPage={onPage}
        options={options}
        tree={options.pages}
      />
      <Section
        title="Links to this page"
        description="From the header, the footer, breadcrumbs and Interlinks. Links written inside the texts of other pages are not counted here."
        bodyClassName="px-5 pt-[18px] pb-5 text-[13.5px]"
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
          <Warn>Neither the header, the footer nor an interlink leads here.</Warn>
        )}
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------

export function SiteMenuTab({
  spec,
  data,
  edit,
  page,
  options,
  onRemove,
}: SiteTabProps & { onRemove: () => void }) {
  const { header, design } = data;
  const addresses = [spec.route, page.path];
  const isHere = (url: string) => addresses.includes(url.split(/[?#]/)[0]);
  const above = options.header.filter((r) => !r.parent_id && !isHere(r.url) && r.url !== '/');
  const nav = siteNav(
    placeSitePage(options.header, { addresses, url: page.path }, header),
    options.pages,
    options.frame,
    true,
  );
  const footer = page.from.filter(([name]) => name === 'Footer').map(([, column]) => column);
  const set = (h: Partial<typeof header>) => edit((d) => ({ ...d, header: { ...d.header, ...h } }));

  return (
    <>
      <Section title="On this page" bodyClassName="flex flex-col gap-2 px-5 pt-3 pb-4">
        <SwitchField
          label="Show the website menu at the top"
          checked={design.menu}
          onChange={(menu) => edit((d) => ({ ...d, design: { ...d.design, menu } }))}
        />
        <SwitchField
          label="Show the website footer"
          checked={design.footer}
          onChange={(footer) => edit((d) => ({ ...d, design: { ...d.design, footer } }))}
        />
      </Section>

      <Section
        title="Link to this page in the header"
        description="Changes the header of every page once you save. The phone menu goes along."
        bodyClassName="grid gap-4 px-5 pt-[18px] pb-5 sm:grid-cols-2"
      >
        <FormField
          label="Place"
          htmlFor={fieldId('header_place')}
          help={page.always ? 'The header always has a link to this page.' : undefined}
        >
          <select
            id={fieldId('header_place')}
            value={header.place === 'link' ? header.under : header.place}
            onChange={(e) => {
              const v = e.target.value;
              const link = v.startsWith('/') || /^https?:/.test(v);
              set({
                place: link ? 'link' : (v as 'none' | 'own'),
                under: link ? v : '',
                label: v === 'none' ? '' : header.label || data.short_name || spec.name,
              });
            }}
            className={selectCls}
          >
            <option value="none" disabled={page.always}>
              Do not show
            </option>
            <option value="own">As its own link</option>
            {above.map((r) => {
              const url = r.url.split(/[?#]/)[0].replace(/(.)\/+$/, '$1');
              return (
                <option key={r.id} value={url}>
                  Under {r.label}
                </option>
              );
            })}
          </select>
        </FormField>
        {header.place === 'none' ? null : (
          <FormField
            label="Name in the header"
            htmlFor={fieldId('header_label')}
            help="Only the menu changes. The page keeps its title and its address."
          >
            <input
              id={fieldId('header_label')}
              value={header.label}
              maxLength={60}
              onChange={(e) => set({ label: e.target.value })}
              className={inputCls}
            />
          </FormField>
        )}
      </Section>

      <Order nav={nav} isMine={(x) => !x.page_id && isHere(x.url)} />

      <Section title="In the footer" bodyClassName="px-5 pt-4 pb-5 text-[13.5px]">
        <p className="m-0">
          {footer.length ? (
            <>
              This page is linked under <b className="font-semibold">{footer.join(', ')}</b>.
            </>
          ) : (
            'The footer has no link to this page.'
          )}{' '}
          Footer links are changed in{' '}
          <Link href="/admin/footer" className="font-semibold text-[#1884E7]">
            Footer
          </Link>
          .
        </p>
      </Section>

      <OldAddresses
        id={spec.route}
        path={page.path}
        admin={options.admin}
        oldAddresses={page.oldAddresses}
      />

      <Section
        title="Remove this page"
        description={
          spec.fixed
            ? `“${spec.name}” cannot be removed: the website’s own work runs on it. Its parts can be hidden in the Content tab.`
            : 'The page goes out of the menus, the footer, the sitemap and the lists, and its visitors are sent to a page you choose. Nothing of it is deleted: you can bring it back from the list of pages.'
        }
        bodyClassName={spec.fixed ? 'hidden' : 'px-5 pt-4 pb-5'}
      >
        {spec.fixed ? null : options.admin ? (
          <button type="button" className={btn.dangerGhost} onClick={onRemove}>
            Remove this page…
          </button>
        ) : (
          <p className="m-0 text-[13px] text-[#64748B]">Only an admin can remove a website page.</p>
        )}
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------
// SEO
// ---------------------------------------------------------------------------

export type OwnMeta = { title: string | { absolute: string }; description: string };

function Count({ n, max }: { n: number; max: number }) {
  return (
    <span className={n > max ? 'font-semibold text-[#B45309]' : 'text-[#64748B]'}>
      {n} of {max}
    </span>
  );
}

/** The title as search engines read it, brand and all: the same rules as the live page. */
export function fullTitle(typed: string, own: OwnMeta['title'], route: string, brand: string) {
  if (!typed) return typeof own === 'string' ? `${own} | ${brand}` : own.absolute;
  if (route === '/') return typed;
  const plain = withoutBrandSuffix(typed, brand);
  return plain.toLowerCase().includes(brand.toLowerCase()) ? plain : `${plain} | ${brand}`;
}

export function SiteSeoTab({
  spec,
  data,
  edit,
  page,
  options,
  own,
}: SiteTabProps & { own: OwnMeta }) {
  const { seo } = data;
  const set = (s: Partial<typeof seo>) => edit((d) => ({ ...d, seo: { ...d.seo, ...s } }));
  if (!spec.hasSeo) {
    return (
      <Section title="Google" bodyClassName="px-5 pt-4 pb-5 text-[13.5px]">
        <p className="m-0">
          This page is only for signing in, so it is kept out of Google and has no title or
          description to set.
        </p>
      </Section>
    );
  }
  const title = fullTitle(seo.title.trim(), own.title, spec.route, options.brand);
  const plainOwn = typeof own.title === 'string' ? own.title : own.title.absolute;
  const description = seo.description.trim() || own.description;
  // Said only where the brand would not fit after the title.
  const short = titleWithBrand(seo.title || plainOwn, options.brand);
  return (
    <>
      <Section
        title="Google"
        description={`Only this page: ${data.short_name || spec.name}, ${page.path}`}
        bodyClassName="flex flex-col gap-4 px-5 pt-[18px] pb-5"
      >
        <div id={fieldId('seo_noindex')}>
          <Choice
            name="index"
            label="Show this page in Google?"
            value={seo.noindex ? 'no' : 'yes'}
            options={[
              { value: 'yes', title: 'Index', text: 'Google may show it.' },
              {
                value: 'no',
                title: 'Noindex',
                text: 'Kept out of Google and the sitemap. Visitors can still open it.',
              },
            ]}
            onChange={(v) => set({ noindex: v === 'no' })}
          />
        </div>
        <FormField
          label="Meta title"
          htmlFor={fieldId('seo_title')}
          counter={<Count n={title.length} max={MAX_TITLE} />}
          help="Left empty, the page’s own title is used."
        >
          <input
            id={fieldId('seo_title')}
            value={seo.title}
            maxLength={120}
            placeholder={plainOwn}
            onChange={(e) => set({ title: e.target.value })}
            className={inputCls}
          />
          {title.length > MAX_TITLE && typeof short !== 'string' && title.includes(' | ') ? (
            <Warn>
              Google shows about {MAX_TITLE} letters. Make it shorter so that “| {options.brand}”
              fits too.
            </Warn>
          ) : null}
        </FormField>
        <FormField
          label="Meta description"
          htmlFor={fieldId('seo_description')}
          counter={<Count n={description.length} max={MAX_DESCRIPTION} />}
          help="Left empty, the page’s own description is used."
        >
          <textarea
            id={fieldId('seo_description')}
            rows={3}
            value={seo.description}
            maxLength={320}
            placeholder={own.description}
            onChange={(e) => set({ description: e.target.value })}
            className={textareaCls}
          />
        </FormField>
        <div className="rounded-lg border border-[#E2E8F0] p-4">
          <p className="m-0 mb-2 text-[12px] font-semibold text-[#64748B]">
            About how Google shows it
          </p>
          <div className="truncate text-[12.5px] text-[#4D5156]">
            {[
              options.siteUrl.replace(/^https?:\/\//, ''),
              ...page.path.split('/').filter(Boolean),
            ].join(' › ')}
          </div>
          <div className="mt-0.5 text-[18px] leading-snug text-[#1A0DAB]">{title}</div>
          <div className="mt-1 text-[13px] leading-snug text-[#4D5156]">{description}</div>
          {seo.noindex ? <Warn>This page is kept out of Google.</Warn> : null}
        </div>
        <div id={fieldId('seo_in_sitemap')}>
          <SwitchField
            label="In the sitemap"
            help={
              seo.noindex
                ? 'A page kept out of Google is not in the sitemap either.'
                : 'The list of pages the website gives to search engines.'
            }
            checked={seo.in_sitemap && !seo.noindex}
            disabled={seo.noindex}
            onChange={(in_sitemap) => set({ in_sitemap })}
          />
        </div>
      </Section>
      <Section title="Schema" bodyClassName="flex flex-col gap-4 px-5 pt-3 pb-5">
        <SwitchField
          label="Add FAQ schema (FAQPage)"
          help="Since 7 May 2026 Google shows no FAQ list in search results, so the schema does no harm and is not needed either. The questions themselves still help visitors."
          checked={data.faq_schema}
          onChange={(faq_schema) => edit((d) => ({ ...d, faq_schema }))}
        />
        <p className="m-0 text-[12.5px] text-[#64748B]">
          The website writes the rest of this page’s schema by itself, such as its breadcrumbs.
          {spec.hasHero ? ' The hero image is also the picture shown when the page is shared.' : ''}
        </p>
      </Section>
    </>
  );
}
