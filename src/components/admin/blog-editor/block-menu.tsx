'use client';

import { useImperativeHandle, useState, type Ref } from 'react';
import type { Editor } from '@tiptap/core';
import type { Snippet } from '@/lib/blog-editor-actions';
import type { Block, EmbedKind } from '@/lib/blog-content';
import { insertBlocks } from './commands';

export type OpenDialog =
  | { kind: 'image' }
  | { kind: 'embed'; embed: EmbedKind }
  | { kind: 'listing' }
  | { kind: 'snippet'; block: Block };

export type BlockItem = {
  label: string;
  group: 'Blocks' | 'Saved blocks';
  words?: string;
  run: (editor: Editor) => void;
  /** Set for a block someone saved, which can be deleted from the list. */
  snippet?: Snippet;
};

const put =
  (...blocks: Block[]) =>
  (e: Editor) =>
    insertBlocks(e, blocks);
const cell = (type: string) => ({ type, content: [{ type: 'paragraph' }] });

/** Everything "/" and "+ Block" offer, in the order shown. */
export function blockItems(
  open: (d: OpenDialog) => void,
  snippets: Snippet[],
  /** A page has a few blocks a post does not. */
  page = false,
): BlockItem[] {
  const item = (label: string, run: BlockItem['run'], words = ''): BlockItem => ({
    label,
    run,
    words,
    group: 'Blocks',
  });
  const saved = (i: BlockItem): BlockItem => ({ ...i, group: 'Saved blocks' });
  return [
    item('Image', () => open({ kind: 'image' }), 'picture photo'),
    item('Video', () => open({ kind: 'embed', embed: 'video' }), 'youtube vimeo'),
    item('Audio', () => open({ kind: 'embed', embed: 'audio' }), 'podcast spotify soundcloud mp3'),
    item(
      'Social media post',
      () => open({ kind: 'embed', embed: 'social' }),
      'twitter x instagram facebook linkedin',
    ),
    item(
      'Table',
      put({
        type: 'table',
        content: [
          { type: 'tableRow', content: [1, 2, 3].map(() => cell('tableHeader')) },
          { type: 'tableRow', content: [1, 2, 3].map(() => cell('tableCell')) },
          { type: 'tableRow', content: [1, 2, 3].map(() => cell('tableCell')) },
        ],
      }),
      'grid rows columns',
    ),
    item(
      'Callout box',
      put({ type: 'callout', attrs: { tone: 'tip' }, content: [{ type: 'paragraph' }] }),
      'tip note warning info',
    ),
    item('Quote', put({ type: 'blockquote', content: [{ type: 'paragraph' }] }), 'blockquote'),
    item('Divider', put({ type: 'horizontalRule' }), 'line separator'),
    item('Code block', put({ type: 'codeBlock', attrs: { language: 'json' } }), 'schema html'),
    item('Button', put({ type: 'button', attrs: { label: 'Read more', href: '' } }), 'link'),
    item('FAQ', put({ type: 'faq' }), 'questions answers accordion'),
    ...(page
      ? [
          item('Cards', put({ type: 'cards' }), 'boxes grid list features'),
          item('Pricing cards', put({ type: 'pricing' }), 'price plans packages cost'),
          item('Businesses', put({ type: 'businesses' }), 'listings directory category city'),
          item('Pages inside this page', put({ type: 'childPages' }), 'sub pages children'),
        ]
      : []),
    item('Business listing card', () => open({ kind: 'listing' }), 'company directory product'),
    saved(item('Author bio', put({ type: 'authorBio' }), 'writer about')),
    saved(item('Newsletter sign-up', put({ type: 'newsletter' }), 'email subscribe')),
    saved(
      item(
        'CTA',
        put({
          type: 'cta',
          attrs: {
            heading: 'Add your business for free',
            text: 'Get found by customers in your city.',
            label: 'Add your business',
            href: '/add-business',
          },
        }),
        'call to action banner',
      ),
    ),
    ...snippets.map((s) => ({
      ...saved(item(s.name, put(...s.content.content))),
      snippet: s,
    })),
  ];
}

export const matching = (items: BlockItem[], q: string) => {
  const needle = q.trim().toLowerCase();
  return needle
    ? items.filter((i) => `${i.label} ${i.words ?? ''}`.toLowerCase().includes(needle))
    : items;
};

export type MenuHandle = { onKey: (key: string) => boolean };

/** The list itself, driven by the arrow keys while the cursor stays in the text. */
export function BlockMenu({
  items,
  onPick,
  onDelete,
  ref,
}: {
  items: BlockItem[];
  onPick: (i: BlockItem) => void;
  onDelete?: (s: Snippet) => void;
  ref?: Ref<MenuHandle>;
}) {
  const [at, setAt] = useState(0);
  const active = Math.min(at, items.length - 1);

  useImperativeHandle(ref, () => ({
    onKey(key) {
      if (!items.length) return false;
      if (key === 'ArrowDown') setAt((active + 1) % items.length);
      else if (key === 'ArrowUp') setAt((active - 1 + items.length) % items.length);
      else if (key === 'Enter' || key === 'Tab') onPick(items[active]);
      else return false;
      return true;
    },
  }));

  return (
    <div
      role="listbox"
      aria-label="Blocks"
      className="max-h-80 w-64 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-[0_12px_32px_rgba(6,35,71,.18)]"
    >
      {items.map((i, n) => (
        <div key={i.snippet?.id ?? i.label}>
          {n === 0 || items[n - 1].group !== i.group ? (
            <div className="px-2.5 pt-2 pb-1 text-[11.5px] font-semibold text-[#64748B]">
              {i.group}
            </div>
          ) : null}
          <div className="flex">
            <button
              type="button"
              role="option"
              aria-selected={n === active}
              ref={n === active ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
              // Keeps the cursor, and so the place for the block, in the text.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(i)}
              className="min-w-0 flex-1 cursor-pointer truncate rounded-md border-0 bg-transparent px-2.5 py-1.5 text-left text-[13.5px] text-[#062347] hover:bg-[#F1F5F9] aria-selected:bg-[#E7F5EA] aria-selected:font-semibold aria-selected:text-[#0C8226]"
            >
              {i.label}
            </button>
            {i.snippet && onDelete ? (
              <button
                type="button"
                aria-label={`Delete saved block ${i.label}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => i.snippet && onDelete(i.snippet)}
                className="cursor-pointer rounded-md border-0 bg-transparent px-2 text-[#94A3B8] hover:text-[#B91C1C]"
              >
                ✕
              </button>
            ) : null}
          </div>
        </div>
      ))}
      {items.length ? null : (
        <div className="px-2.5 py-2 text-[13px] text-[#64748B]">No block with that name.</div>
      )}
    </div>
  );
}
