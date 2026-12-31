'use client';

import type { ReactNode } from 'react';
import { inlineText, type Block, type CardItem, type FaqItem } from '@/lib/blog-content';
import type { PageImage } from '@/lib/custom-page';
import type { EditorImage } from '@/lib/blog-editor-actions';
import { mediaUrl } from '@/lib/media';
import { flatten } from '@/lib/nav-tree';
import { btn } from '../kit';
import type { TabProps } from './types';

export const toEditorImage = (i: PageImage | null): EditorImage | null =>
  i && { ...i, url: mediaUrl(i.path) };
export const toPageImage = (i: EditorImage | null): PageImage | null =>
  i && { id: i.id, path: i.path, alt: i.alt, width: i.width, height: i.height };

/** Something worth a look; it never stops a save. */
export function Warn({ children }: { children: ReactNode }) {
  return (
    <div className="mt-1.5 rounded-md bg-[#FFFBEB] px-2.5 py-1.5 text-[12.5px] text-[#92400E]">
      {children}
    </div>
  );
}

/** Two or more choices as large buttons, each with a line on what it does. */
export function Choice<T extends string>({
  name,
  label,
  value,
  options,
  onChange,
}: {
  name: string;
  label: string;
  value: T;
  options: { value: T; title: string; text: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="mb-1.5 p-0 text-[13px] font-semibold text-[#062347]">{label}</legend>
      {options.map((o) => (
        <label
          key={o.value}
          className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#CBD5E1] bg-white p-3 has-checked:border-[#0C8226] has-checked:bg-[#F0FAF2] has-focus-visible:ring-2 has-focus-visible:ring-[#1884E7]/40"
        >
          <input
            type="radio"
            name={name}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="mt-0.5 size-4 accent-[#0C8226]"
          />
          <span>
            <span className="block text-[13.5px] font-semibold text-[#062347]">{o.title}</span>
            <span className="mt-0.5 block text-[12.5px] text-[#64748B]">{o.text}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

const PART: Record<string, string> = {
  paragraph: 'Text',
  bulletList: 'List',
  orderedList: 'Numbered list',
  blockquote: 'Quote',
  callout: 'Callout box',
  horizontalRule: 'Line',
  codeBlock: 'Code',
  table: 'Table',
  image: 'Image',
  embed: 'Video or post',
  button: 'Button',
  cta: 'Call to action',
  faq: 'FAQ section',
  cards: 'Cards',
  pricing: 'Pricing cards',
  businesses: 'Businesses',
  childPages: 'Pages inside this page',
  listing: 'Listing card',
  authorBio: 'About the author',
  newsletter: 'Newsletter box',
};

const wordsIn = (b: Block): string =>
  b.type === 'text' ? (b.text ?? '') : (b.content ?? []).map(wordsIn).join(' ');

/** What a part is, and its first words. */
export function describePart(b: Block): { kind: string; text: string } {
  const a = b.attrs ?? {};
  const kind = b.type === 'heading' ? `Heading H${a.level}` : (PART[b.type] ?? 'Part');
  const text =
    b.type === 'faq'
      ? `${a.heading || 'No heading'} (${((a.items as FaqItem[]) ?? []).length})`
      : b.type === 'cards'
        ? ((a.items as CardItem[]) ?? [])
            .map((c) => c.title)
            .filter(Boolean)
            .join(', ')
        : b.type === 'image'
          ? String(a.alt || a.caption || '')
          : String(a.heading || a.label || a.name || a.url || '') || inlineText(b) || wordsIn(b);
  return { kind, text: text.replace(/\s+/g, ' ').trim().slice(0, 90) };
}

/** Where the page is in the header, and one button that puts it there or takes it out. */
export function HeaderLine({ page, change, nav, id, tree, options, open }: TabProps) {
  const inside = Boolean(page.parent_id || page.parent_path);
  const found = flatten(nav).find((x) => x.item.page_id === id);
  const parent = page.parent_id ? tree.find((p) => p.id === page.parent_id) : null;
  const above = parent?.title ?? options.site.find((s) => s.route === page.parent_path)?.name ?? '';
  const under = page.header_under && options.header.find((r) => r.id === page.header_under);

  // Its main page is not in the header, so there is nothing for it to stand under.
  const lost = page.header_place === 'parent' && !found;
  const text = found
    ? page.header_place === 'parent'
      ? `In the header, under “${above}”.`
      : page.header_place === 'link' && under
        ? `In the header, under “${under.label}”.`
        : 'In the header, as a link of its own.'
    : lost
      ? `Not in the header: “${above}” is not there either.`
      : 'Not in the header.';
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <p
        className={`m-0 flex-1 text-[13.5px] font-semibold ${found ? 'text-[#0C6B1F]' : 'text-[#92400E]'}`}
      >
        {text}
      </p>
      {lost ? (
        <>
          {parent ? (
            <a
              href={`/admin/pages/${parent.id}?tab=menu`}
              target="_blank"
              rel="noopener"
              className={`${btn.secondary} hover:no-underline`}
            >
              Open “{parent.title}” ↗
            </a>
          ) : null}
          <button
            type="button"
            className={btn.secondary}
            onClick={() => change({ header_place: 'own' })}
          >
            Give it its own link
          </button>
        </>
      ) : found ? (
        <button
          type="button"
          className={btn.secondary}
          onClick={() => change({ header_place: 'none' })}
        >
          Take out of the header
        </button>
      ) : (
        <button
          type="button"
          className={btn.secondary}
          onClick={() => change({ header_place: inside ? 'parent' : 'own' })}
        >
          Put in the header
        </button>
      )}
      {found ? null : (
        <button
          type="button"
          className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-semibold text-[#1884E7]"
          onClick={() => open('menu', 'header_place')}
        >
          More choices
        </button>
      )}
    </div>
  );
}
