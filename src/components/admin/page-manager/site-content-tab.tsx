'use client';

import { useRef, useState, type RefObject } from 'react';
import type { BodyExtras } from '@/components/blog/post-body';
import type { Doc } from '@/lib/blog-content';
import { slugify } from '@/lib/form-data';
import {
  isHidden,
  newPartKey,
  partWords,
  setPart,
  type SiteData,
  type SpecPart,
} from '@/lib/site-edit';
import type { LayoutItem } from '@/lib/site-layout';
import { BlogEditor, type BlogEditorHandle } from '../blog-editor/blog-editor';
import { LinkHelp, SectionFields } from '../content-editor';
import { FormField, Section, SwitchField, btn, inputCls, rowAct } from '../kit';
import { toast } from '../toaster';
import { HeroBox } from './hero-box';
import { Warn } from './shared';
import type { SiteTabProps } from './site-types';
import { fieldId } from './types';

export type AddedEditors = RefObject<Map<string, BlogEditorHandle>>;

const TAG = {
  working: 'bg-[#EFF4FF] text-[#1E40AF]',
  hidden: 'bg-[#F1F5F9] text-[#475569]',
  changed: 'bg-[#FEF3C7] text-[#92400E]',
  added: 'bg-[#E7F6EA] text-[#0C6B1F]',
};
function Tag({ tone, children }: { tone: keyof typeof TAG; children: React.ReactNode }) {
  return (
    <span className={`shrink-0 rounded px-1.5 py-px text-[11px] font-semibold ${TAG[tone]}`}>
      {children}
    </span>
  );
}

/** Every part of the page with its texts, its name and its address. */
export function SiteContentTab(
  props: SiteTabProps & {
    /** The parts whose fields are open. */
    opened: ReadonlySet<string>;
    toggle: (key: string) => void;
    editors: AddedEditors;
    extras: BodyExtras;
  },
) {
  const { spec, data, original, edit, page, options, changes, open, toggle, track } = props;
  const lower = data.parts.filter((i) => !i.removed);
  const removed = data.parts.filter((i) => i.removed);
  const name = (i: LayoutItem) =>
    i.content ? partWords(i) : (spec.parts.find((p) => p.key === i.key)?.label ?? i.key);
  const base = page.path.slice(0, page.path.lastIndexOf('/'));
  const heroChanged = changes.some((c) => c.key === 'hero');

  function move(key: string, dir: -1 | 1) {
    edit((d) => {
      const shown = d.parts.filter((i) => !i.removed);
      const at = shown.findIndex((i) => i.key === key);
      const other = shown[at + dir];
      if (!other) return d;
      const parts = [...d.parts];
      const [a, b] = [parts.findIndex((i) => i.key === key), parts.indexOf(other)];
      [parts[a], parts[b]] = [parts[b], parts[a]];
      return { ...d, parts };
    });
  }
  const put = (key: string, to: 'show' | 'hide' | 'remove') =>
    edit((d) => setPart(spec, d, key, to));

  function remove(item: LayoutItem) {
    const before = data;
    put(item.key, 'remove');
    toast(`“${name(item)}” is off the page. It is kept under “Removed parts”.`, {
      undo: () => edit(() => before),
    });
  }

  function add() {
    const key = newPartKey(data.parts);
    edit((d) => ({
      ...d,
      parts: [
        ...d.parts.filter((i) => !i.removed),
        {
          key,
          hidden: false,
          content: { type: 'doc', content: [{ type: 'heading', attrs: { level: 2 } }] },
        },
        ...d.parts.filter((i) => i.removed),
      ],
    }));
    toggle(key);
    open('content', `part-${key}`);
  }

  return (
    <>
      {spec.hasHero ? (
        <>
          <HeroBox
            hero={data.hero}
            onChange={(hero) => edit((d) => ({ ...d, hero }))}
            track={track}
          />
          {heroChanged ? (
            <button
              type="button"
              className={`${btn.secondary} -mt-1 self-start`}
              onClick={() => edit((d) => ({ ...d, hero: original.hero }))}
            >
              {original.hero.image ? 'Original picture back' : 'Back to no picture, as it was'}
            </button>
          ) : null}
        </>
      ) : null}

      <Section title="Name and address" bodyClassName="flex flex-col gap-4 px-5 pt-[18px] pb-5">
        <FormField
          label="Name in breadcrumbs, lists and cards"
          htmlFor={fieldId('short_name')}
          help={`${spec.hasTop ? `The title on the page itself is in “${spec.parts[0].label}” below. ` : ''}The name in the header is in the Menu tab.`}
        >
          <input
            id={fieldId('short_name')}
            value={data.short_name}
            maxLength={60}
            placeholder={spec.name}
            onChange={(e) => edit((d) => ({ ...d, short_name: e.target.value }))}
            className={inputCls}
          />
        </FormField>
        <FormField
          label="Page address"
          htmlFor={fieldId('slug')}
          help={
            spec.fixed
              ? 'The website’s own work runs on this page, so its address stays as it is.'
              : options.admin
                ? 'If you change it, the old address opens the new one by itself, and every link of the website follows.'
                : 'Only an admin can change the address of a website page.'
          }
        >
          <span className="flex items-center gap-1.5">
            <code className="shrink-0 text-[13px] text-[#64748B]">
              {spec.fixed ? page.path : `${base}/`}
            </code>
            {spec.fixed ? null : (
              <input
                id={fieldId('slug')}
                value={data.slug}
                maxLength={80}
                disabled={!options.admin}
                onChange={(e) => {
                  const slug = e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                  edit((d) => ({ ...d, slug }));
                }}
                onBlur={() => {
                  const slug = slugify(data.slug);
                  if (slug && slug !== data.slug) edit((d) => ({ ...d, slug }));
                }}
                className={`${inputCls} disabled:bg-[#F8FAFC]`}
              />
            )}
          </span>
        </FormField>
      </Section>

      <Section
        title="Parts of the page"
        description="From top to bottom. Open one to change its text. ↑ ↓ change its place, Hide takes it off the page and keeps it here."
        bodyClassName="p-0"
      >
        <ol id={fieldId('parts')} className="m-0 list-none divide-y divide-[#EEF2F7] p-0">
          {spec.hasTop ? (
            <Part {...props} part={spec.parts[0]} label={spec.parts[0].label} />
          ) : null}
          {lower.map((item, i) => {
            const part = spec.parts.find((p) => p.key === item.key);
            const hidden = isHidden(spec, data, item);
            const label = name(item);
            return (
              <Part
                key={item.key}
                {...props}
                part={part}
                item={item}
                label={label}
                hidden={hidden}
                actions={
                  <>
                    <button
                      type="button"
                      aria-label={`Move ${label} up`}
                      disabled={i === 0}
                      className={rowAct.base}
                      onClick={() => move(item.key, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${label} down`}
                      disabled={i === lower.length - 1}
                      className={rowAct.base}
                      onClick={() => move(item.key, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      aria-pressed={hidden}
                      aria-label={`${hidden ? 'Show' : 'Hide'} ${label}`}
                      className={rowAct.base}
                      onClick={() => put(item.key, hidden ? 'show' : 'hide')}
                    >
                      {hidden ? 'Show' : 'Hide'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${label}`}
                      className={rowAct.bad}
                      onClick={() => remove(item)}
                    >
                      ✕
                    </button>
                  </>
                }
              />
            );
          })}
        </ol>
        <div className="border-t border-[#EEF2F7] px-5 py-3">
          <button type="button" className={btn.secondary} onClick={add}>
            + Add a new part
          </button>
          <span className="ml-3 text-[12.5px] text-[#64748B]">
            Text, pictures, cards, prices, questions: any block a new page can have.
          </span>
        </div>
      </Section>

      {removed.length ? (
        <Section
          title="Removed parts"
          description="Off the page, but not lost."
          bodyClassName="p-0"
        >
          <ul className="m-0 list-none divide-y divide-[#EEF2F7] p-0">
            {removed.map((item) => (
              <li key={item.key} className="flex items-center gap-2 px-5 py-2.5 text-[13.5px]">
                <span className="min-w-0 flex-1 truncate font-semibold text-[#475569]">
                  {name(item)}
                </span>
                <button
                  type="button"
                  aria-label={`Bring back ${name(item)}`}
                  className={rowAct.ok}
                  onClick={() => put(item.key, 'show')}
                >
                  Bring back
                </button>
                {item.content ? (
                  <button
                    type="button"
                    aria-label={`Delete ${name(item)} for good`}
                    className={rowAct.bad}
                    onClick={() => {
                      const before = data;
                      edit((d) => ({ ...d, parts: d.parts.filter((x) => x.key !== item.key) }));
                      toast('The part is deleted.', { undo: () => edit(() => before) });
                    }}
                  >
                    Delete
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </>
  );
}

/** One part: its line in the list and, opened, its fields. */
function Part({
  data,
  original,
  changes,
  edit,
  page,
  options,
  anew,
  opened,
  toggle,
  editors,
  extras,
  part,
  item,
  label,
  hidden = false,
  actions,
}: React.ComponentProps<typeof SiteContentTab> & {
  /** Null for a part made here. */
  part?: SpecPart;
  item?: LayoutItem;
  label: string;
  hidden?: boolean;
  actions?: React.ReactNode;
}) {
  const key = part?.key ?? item!.key;
  const isOpen = opened.has(key);
  const texts = part?.texts ?? [];
  const mine = changes.filter((c) => c.at === key && /^(text|on):/.test(c.key));
  const own = mine.filter((c) => !texts.some((t) => t.shared && c.key.split(':')[1] === t.id));

  const reset = () =>
    edit((d) => {
      const next = { ...d.texts };
      for (const t of texts) {
        if (t.shared) continue;
        const [was, is] = [original.texts[t.id], d.texts[t.id]];
        next[t.id] = {
          ...is,
          data: {
            ...is.data,
            ...Object.fromEntries(Object.keys(t.fields).map((k) => [k, was.data[k]])),
          },
        };
      }
      return { ...d, texts: next };
    }, true);

  return (
    <li id={fieldId(`part-${key}`)} className="scroll-mt-4">
      <div className="flex items-center gap-1 py-1.5 pr-2 pl-3">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => toggle(key)}
          className={`flex min-w-0 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 py-1 text-left text-[13.5px] font-semibold text-[#062347] hover:text-[#0C8226] ${hidden ? 'opacity-60' : ''}`}
        >
          <span aria-hidden className="w-3 shrink-0 text-[11px] text-[#64748B]">
            {isOpen ? '▾' : '▸'}
          </span>
          <span className={`truncate ${hidden ? 'line-through' : ''}`}>{label}</span>
          {part?.working ? <Tag tone="working">Working part</Tag> : null}
          {part ? null : <Tag tone="added">New</Tag>}
          {hidden ? <Tag tone="hidden">Hidden</Tag> : null}
          {mine.length ? <Tag tone="changed">{mine.length} changed</Tag> : null}
        </button>
        {actions ?? <span className="shrink-0 pr-2 text-[12px] text-[#64748B]">always first</span>}
      </div>
      {hidden && part?.working ? (
        <div className="px-5 pb-3">
          <Warn>
            This part does the real work of the page. While it is hidden, visitors cannot use it.
          </Warn>
        </div>
      ) : null}
      {isOpen ? (
        <div className="flex flex-col gap-5 border-t border-[#EEF2F7] bg-[#FBFCFE] px-5 py-4">
          {part?.working ? (
            <p className="m-0 rounded-md bg-[#EFF4FF] px-2.5 py-1.5 text-[12.5px] text-[#1E40AF]">
              Working part. {part.working} Its place and its words change here; how it works is in
              the code.
            </p>
          ) : null}
          {item?.content ? (
            <AddedPart
              key={`${key}-${anew}`}
              id={key}
              content={item.content}
              onChange={(content) =>
                edit((d) => ({
                  ...d,
                  parts: d.parts.map((i) => (i.key === key ? { ...i, content } : i)),
                }))
              }
              editors={editors}
              options={options}
              extras={extras}
            />
          ) : null}
          {part && !texts.length ? (
            <p className="m-0 text-[13px] text-[#64748B]">This part has no words of its own.</p>
          ) : null}
          <LinkHelp value={{ choices: options.linkChoices }}>
            {texts.map((t) => (
              <TextFields
                key={t.id}
                t={t}
                data={data}
                edit={edit}
                media={page.media}
                anew={anew}
                titled={texts.length > 1}
                switchable={t.hideable && part?.switch !== t.id && !t.shared}
              />
            ))}
          </LinkHelp>
          {own.length ? (
            <button type="button" className={`${btn.secondary} self-start`} onClick={reset}>
              Original text back
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** The fields one text of the page has in Admin → Content. */
export function TextFields({
  t,
  data,
  edit,
  media,
  anew,
  titled,
  switchable,
  idPrefix = 'site',
}: {
  t: SpecPart['texts'][number];
  data: SiteData;
  edit: SiteTabProps['edit'];
  media: SiteTabProps['page']['media'];
  anew: number;
  titled: boolean;
  switchable: boolean;
  idPrefix?: string;
}) {
  const text = data.texts[t.id];
  const set = (p: Partial<typeof text>) =>
    edit((d) => ({ ...d, texts: { ...d.texts, [t.id]: { ...d.texts[t.id], ...p } } }));
  return (
    <div className="flex flex-col gap-5">
      {titled ? (
        <h4 className="font-display m-0 text-[14px] font-bold text-[#062347]">{t.label}</h4>
      ) : null}
      {t.shared ? (
        <div className="-mt-3">
          <Warn>These words also show on {t.shared}. What you change here changes there too.</Warn>
        </div>
      ) : null}
      {switchable ? (
        <SwitchField label={`Show “${t.label}”`} checked={text.on} onChange={(on) => set({ on })} />
      ) : null}
      <SectionFields
        idPrefix={`${idPrefix}-${t.id.replace('.', '-')}`}
        fields={t.fields}
        values={text.data}
        media={media}
        mountKey={String(anew)}
        onChange={(k, v) =>
          edit((d) => ({
            ...d,
            texts: {
              ...d.texts,
              [t.id]: { ...d.texts[t.id], data: { ...d.texts[t.id].data, [k]: v } },
            },
          }))
        }
      />
    </div>
  );
}

/** Without the empty line the writing screen keeps at its end. */
export const trimmed = (doc: Doc): Doc => {
  const last = doc.content.at(-1);
  return last?.type === 'paragraph' && !last.content?.length
    ? { ...doc, content: doc.content.slice(0, -1) }
    : doc;
};

/** The writing screen of a part made here. It keeps its own state while it is open. */
function AddedPart({
  id,
  content,
  onChange,
  editors,
  options,
  extras,
}: {
  id: string;
  content: Doc;
  onChange: (doc: Doc) => void;
  editors: AddedEditors;
  options: SiteTabProps['options'];
  extras: BodyExtras;
}) {
  const [initial] = useState(content);
  // What the writing screen makes of the saved text is not a change.
  const text = useRef<string | null>(null);
  return (
    <BlogEditor
      ref={(handle) => {
        const all = editors.current;
        if (handle) all.set(id, handle);
        return () => void all.delete(id);
      }}
      initial={initial}
      snippets={options.snippets}
      extras={extras}
      page={options.blocks}
      onChange={(doc) => {
        const next = trimmed(doc);
        const words = JSON.stringify(next);
        const first = text.current === null;
        if (words === text.current) return;
        text.current = words;
        if (!first) onChange(next);
      }}
    />
  );
}

/** The parts below the top that carry questions, for the FAQs tab. */
export const faqTexts = (parts: SpecPart[]) =>
  parts.flatMap((part) =>
    part.texts.flatMap((t) => {
      const list = Object.entries(t.fields).find(
        ([, f]) =>
          f.kind === 'list' &&
          (('question' in f.item && 'answer' in f.item) || ('q' in f.item && 'a' in f.item)),
      );
      return list ? [{ part, t, list: list[0] }] : [];
    }),
  );
