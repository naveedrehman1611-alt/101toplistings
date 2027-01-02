'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Extension, Node, mergeAttributes } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type ReactNodeViewProps,
} from '@tiptap/react';
import type { EditorImage } from '@/lib/blog-editor-actions';
import {
  CALLOUT_TONES,
  LAYOUTS,
  MAX_BUSINESSES,
  type CardItem,
  type FaqItem,
  type ImageSize,
  type PriceItem,
} from '@/lib/blog-content';
import { mediaUrl } from '@/lib/media';
import { safeHref } from '@/components/markdown';
import { EmbedBlock } from '@/components/blog/blocks';
import { AuthorBox } from '@/components/blog/author-box';
import type { BodyExtras } from '@/components/blog/post-body';
import { ImageDialog, type PickedImage } from './image-dialog';

/**
 * The article's own blocks. Each is kept as plain attributes (see
 * lib/blog-content.ts) and looks here as it does on the site, with its fields
 * open for typing.
 */

/** Pictures on their way to the library, by the id their block carries meanwhile. */
export type Uploads = {
  preview: Map<string, string>;
  done: Map<string, EditorImage>;
  start: (file: File) => { uploadId: string; work: Promise<EditorImage> };
};
/** What the blocks only a page has let the writer choose from. */
export type PageBlockChoices = {
  categories: { id: string; name: string }[];
  cities: { id: string; name: string }[];
  /** Services that have prices of their own. */
  services: { slug: string; name: string }[];
};

export const EditorContext = createContext<{
  uploads: Uploads;
  extras: BodyExtras;
  page?: PageBlockChoices;
} | null>(null);

export const imageAttrs = (i: EditorImage) => ({
  id: i.id,
  path: i.path,
  width: i.width,
  height: i.height,
  uploadId: null,
});

const field =
  'w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[13.5px] text-[#0F172A] outline-none focus:border-[#1884E7]';
const small =
  'cursor-pointer rounded border-0 bg-transparent px-2 py-1 text-[12.5px] font-semibold text-[#062347] hover:bg-[#EFF4FF]';

/** A frame for a block that is chosen as a whole; the bar on top drags it. */
function Frame({
  label,
  selected,
  tools,
  children,
}: {
  label: string;
  selected: boolean;
  tools?: ReactNode;
  children: ReactNode;
}) {
  return (
    <NodeViewWrapper
      className={`mt-6 rounded-xl border bg-white ${
        selected ? 'border-[#1884E7] ring-2 ring-[#1884E7]/25' : 'border-[#E2E8F0]'
      }`}
    >
      <div
        contentEditable={false}
        data-drag-handle
        className="flex cursor-grab items-center gap-1 rounded-t-xl border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-[12px] text-[#64748B] select-none"
      >
        <span aria-hidden>⠿</span> {label}
        <span className="ml-auto flex">{tools}</span>
      </div>
      <div contentEditable={false} className="p-3">
        {children}
      </div>
    </NodeViewWrapper>
  );
}

/** Keeps its own text while typing, so the caret does not jump. */
function Text({
  value,
  onChange,
  label,
  placeholder,
  area = false,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder?: string;
  area?: boolean;
}) {
  const [text, setText] = useState(value);
  const [from, setFrom] = useState(value);
  // Undo, or a move, changed it from outside.
  if (value !== from) {
    setFrom(value);
    if (value !== text) setText(value);
  }
  const props = {
    value: text,
    'aria-label': label,
    placeholder: placeholder ?? label,
    className: field,
    onChange: (e: { target: { value: string } }) => {
      setText(e.target.value);
      setFrom(e.target.value);
      onChange(e.target.value);
    },
  };
  return area ? <textarea rows={2} {...props} /> : <input {...props} />;
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');

// ---------------------------------------------------------------------------

function ImageView({ node, selected, updateAttributes, deleteNode, editor }: ReactNodeViewProps) {
  const ctx = useContext(EditorContext);
  const [dialog, setDialog] = useState<null | 'replace' | 'crop'>(null);
  const a = node.attrs;
  const uploadId = str(a.uploadId);
  const finished = uploadId ? ctx?.uploads.done.get(uploadId) : undefined;

  // Redo can bring back a block from while its picture was still on its way.
  useEffect(() => {
    if (finished) updateAttributes(imageAttrs(finished));
  }, [finished, updateAttributes]);

  if (uploadId) {
    const preview = ctx?.uploads.preview.get(uploadId);
    return (
      <NodeViewWrapper className="relative mt-6 overflow-hidden rounded-xl border-2 border-dashed border-[#0C8226] bg-[#E7F5EA]">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="block max-h-72 w-full object-contain opacity-40" />
        ) : null}
        <p
          contentEditable={false}
          role="status"
          className="absolute inset-0 m-0 grid min-h-16 place-items-center font-semibold text-[#0C8226]"
        >
          Uploading…
        </p>
      </NodeViewWrapper>
    );
  }

  function picked(p: PickedImage) {
    setDialog(null);
    if ('image' in p)
      return updateAttributes({ ...imageAttrs(p.image), alt: p.image.alt || a.alt });
    const old = { id: a.id, path: a.path, width: a.width, height: a.height };
    const job = ctx?.uploads.start(p.file);
    if (!job) return;
    updateAttributes({ uploadId: job.uploadId });
    // A failed replacement leaves the picture that was there.
    job.work.catch(() => {
      editor.state.doc.descendants((n, pos) => {
        if (n.attrs.uploadId === job.uploadId) {
          editor.view.dispatch(
            editor.state.tr.setNodeMarkup(pos, null, { ...n.attrs, ...old, uploadId: null }),
          );
        }
      });
    });
  }

  if (!a.path) {
    return (
      <NodeViewWrapper
        className={`mt-6 rounded-xl border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 ${selected ? 'ring-3 ring-[#1884E7]' : ''}`}
      >
        <div contentEditable={false} className="flex flex-wrap items-center gap-2 text-[13.5px]">
          <span className="min-w-0 flex-1">
            Picture to choose: <b className="font-semibold">{str(a.alt)}</b>
          </span>
          <button type="button" className={small} onClick={() => setDialog('replace')}>
            Choose a picture
          </button>
          <button type="button" className={small} onClick={deleteNode}>
            Remove
          </button>
        </div>
        {dialog ? (
          <ImageDialog title="Choose a picture" onDone={picked} onCancel={() => setDialog(null)} />
        ) : null}
      </NodeViewWrapper>
    );
  }

  const url = mediaUrl(str(a.path));
  const width = { full: '100%', medium: '75%', small: '50%' }[a.size as ImageSize] ?? '100%';
  return (
    <NodeViewWrapper className="mt-6">
      <figure
        style={{ width }}
        className={`relative m-0 mx-auto rounded-xl ${selected ? 'ring-3 ring-[#1884E7]' : ''}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          data-drag-handle
          src={url}
          alt={str(a.alt)}
          className="block w-full cursor-grab rounded-xl"
        />
        <div
          contentEditable={false}
          className="absolute top-2 right-2 flex flex-wrap justify-end gap-0.5 rounded-lg bg-white p-1 shadow-md"
        >
          <button type="button" className={small} onClick={() => setDialog('crop')}>
            Crop
          </button>
          <select
            aria-label="Picture size"
            value={str(a.size)}
            onChange={(e) => updateAttributes({ size: e.target.value })}
            className={small}
          >
            <option value="full">Full width</option>
            <option value="medium">Medium</option>
            <option value="small">Small</option>
          </select>
          <button type="button" className={small} onClick={() => setDialog('replace')}>
            Replace
          </button>
          <button type="button" className={small} onClick={deleteNode}>
            Delete
          </button>
        </div>
      </figure>
      <div contentEditable={false} className="mt-2 grid gap-2 sm:grid-cols-2">
        <Text
          label="Alt text"
          placeholder="Alt text: what the picture shows"
          value={str(a.alt)}
          onChange={(alt) => updateAttributes({ alt })}
        />
        <Text
          label="Caption"
          placeholder="Caption (optional)"
          value={str(a.caption)}
          onChange={(caption) => updateAttributes({ caption })}
        />
      </div>
      {dialog ? (
        <div contentEditable={false}>
          <ImageDialog
            title={dialog === 'crop' ? 'Crop the picture' : 'Replace the picture'}
            crop={dialog === 'crop' ? { url, name: str(a.path).split('/').pop() ?? '' } : undefined}
            onDone={picked}
            onCancel={() => setDialog(null)}
          />
        </div>
      ) : null}
    </NodeViewWrapper>
  );
}

function EmbedView({ node, selected, updateAttributes }: ReactNodeViewProps) {
  return (
    <Frame label={str(node.attrs.url)} selected={selected}>
      {/* The player would swallow the click that selects the block. */}
      <div className={`[&>figure]:mt-0 ${selected ? '' : 'pointer-events-none'}`}>
        <EmbedBlock url={str(node.attrs.url)} />
      </div>
      <div className="mt-2">
        <Text
          label="Caption"
          placeholder="Caption (optional)"
          value={str(node.attrs.caption)}
          onChange={(caption) => updateAttributes({ caption })}
        />
      </div>
    </Frame>
  );
}

const linkHint = (href: string) =>
  href && !safeHref(href) ? (
    <p className="m-0 mt-1 min-h-0 text-[12.5px] text-[#B91C1C]">
      Use a path on this site (/add-business) or a full https:// address.
    </p>
  ) : null;

function ButtonView({ node, selected, updateAttributes }: ReactNodeViewProps) {
  const { label, href } = node.attrs;
  return (
    <Frame label="Button" selected={selected}>
      <span className="bg-primary-container inline-flex min-h-11 items-center rounded-lg px-5 text-sm font-semibold text-white">
        {label || 'Button'}
      </span>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Text
          label="Words on the button"
          value={label}
          onChange={(v) => updateAttributes({ label: v })}
        />
        <Text
          label="Link"
          placeholder="Link: /add-business or https://…"
          value={href}
          onChange={(v) => updateAttributes({ href: v })}
        />
      </div>
      {linkHint(href)}
    </Frame>
  );
}

function CtaView({ node, selected, updateAttributes }: ReactNodeViewProps) {
  const a = node.attrs;
  return (
    <Frame label="CTA box" selected={selected}>
      <div className="bg-hero-navy grid gap-2 rounded-xl p-4">
        <Text
          label="Heading"
          value={a.heading}
          onChange={(v) => updateAttributes({ heading: v })}
        />
        <Text
          label="Text"
          placeholder="Text (optional)"
          value={a.text}
          onChange={(v) => updateAttributes({ text: v })}
        />
        <div className="grid gap-2 sm:grid-cols-2">
          <Text
            label="Words on the button"
            value={a.label}
            onChange={(v) => updateAttributes({ label: v })}
          />
          <Text
            label="Link"
            placeholder="Link: /add-business or https://…"
            value={a.href}
            onChange={(v) => updateAttributes({ href: v })}
          />
        </div>
      </div>
      {linkHint(a.href)}
    </Frame>
  );
}

function FaqView({ node, selected, updateAttributes }: ReactNodeViewProps) {
  const items = (node.attrs.items as FaqItem[]) ?? [];
  const change = (i: number, p: Partial<FaqItem>) =>
    updateAttributes({ items: items.map((x, n) => (n === i ? { ...x, ...p } : x)) });
  return (
    <Frame label={node.attrs.heading ? `FAQ: ${node.attrs.heading}` : 'FAQ'} selected={selected}>
      <div className="grid gap-3">
        <Text
          label="Heading over the questions"
          placeholder="Heading over the questions (optional)"
          value={str(node.attrs.heading)}
          onChange={(heading) => updateAttributes({ heading })}
        />
        {items.map((x, i) => (
          <div key={i} className="grid gap-1.5">
            <div className="flex gap-2">
              <Text
                label={`Question ${i + 1}`}
                value={x.question}
                onChange={(question) => change(i, { question })}
              />
              {items.length > 1 ? (
                <button
                  type="button"
                  aria-label={`Remove question ${i + 1}`}
                  className={small}
                  onClick={() => updateAttributes({ items: items.filter((_, n) => n !== i) })}
                >
                  ✕
                </button>
              ) : null}
            </div>
            <Text
              area
              label={`Answer ${i + 1}`}
              value={x.answer}
              onChange={(answer) => change(i, { answer })}
            />
          </div>
        ))}
      </div>
      <button
        type="button"
        className={`${small} mt-2`}
        onClick={() => updateAttributes({ items: [...items, { question: '', answer: '' }] })}
      >
        + Add a question
      </button>
    </Frame>
  );
}

function ListingView({ node, selected }: ReactNodeViewProps) {
  return (
    <Frame label="Business listing card" selected={selected}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="m-0 min-h-0 font-bold text-[#062347]">{node.attrs.name}</p>
          <p className="m-0 min-h-0 text-[13px]">
            Its logo, city and rating are filled in on the page.
          </p>
        </div>
        <span className="bg-primary-container rounded-lg px-4 py-2 text-sm font-semibold text-white">
          View Profile
        </span>
      </div>
    </Frame>
  );
}

function AuthorBioView({ selected }: ReactNodeViewProps) {
  const x = useContext(EditorContext)?.extras;
  return (
    <Frame label="Author bio" selected={selected}>
      <div className="[&>section]:mt-0">
        {x?.author ? (
          <AuthorBox author={x.author} label={x.labels.written_by} />
        ) : (
          <p className="m-0">The post’s author will be shown here.</p>
        )}
      </div>
    </Frame>
  );
}

function NewsletterView({ selected }: ReactNodeViewProps) {
  const x = useContext(EditorContext)?.extras;
  return (
    <Frame label="Newsletter sign-up" selected={selected}>
      <div className="bg-hero-navy rounded-xl p-4 text-white">
        <p className="m-0 min-h-0 font-bold text-white">{x?.labels.newsletter_heading}</p>
        <p className="m-0 min-h-0 text-sm text-white/80">{x?.labels.newsletter_text}</p>
        <div className="mt-3 flex gap-2 text-sm">
          <span className="flex-1 rounded-lg border border-white/25 px-3 py-2 text-white/60">
            Enter your email
          </span>
          <span className="bg-primary-container rounded-lg px-4 py-2 font-semibold">Subscribe</span>
        </div>
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------------------
// Blocks of a page
// ---------------------------------------------------------------------------

function LayoutSelect({
  value,
  onChange,
}: {
  value: unknown;
  onChange: (v: Record<string, unknown>) => void;
}) {
  return (
    <select
      aria-label="How it is shown"
      value={value === 'list' ? 'list' : 'grid'}
      onChange={(e) => onChange({ layout: e.target.value })}
      className={small}
    >
      {LAYOUTS.map((l) => (
        <option key={l} value={l}>
          {l === 'grid' ? 'Show as a grid' : 'Show as a list'}
        </option>
      ))}
    </select>
  );
}

/** ↑ ↓ ✕ for one item of a block's list. */
function ItemTools<T>({
  items,
  at,
  name,
  onChange,
}: {
  items: T[];
  at: number;
  name: string;
  onChange: (items: T[]) => void;
}) {
  const move = (to: number) => {
    const next = [...items];
    [next[at], next[to]] = [next[to], next[at]];
    onChange(next);
  };
  return (
    <span className="ml-auto flex">
      <button
        type="button"
        className={`${small} disabled:opacity-30`}
        aria-label={`Move ${name} up`}
        disabled={at === 0}
        onClick={() => move(at - 1)}
      >
        ↑
      </button>
      <button
        type="button"
        className={`${small} disabled:opacity-30`}
        aria-label={`Move ${name} down`}
        disabled={at === items.length - 1}
        onClick={() => move(at + 1)}
      >
        ↓
      </button>
      <button
        type="button"
        className={`${small} disabled:opacity-30`}
        aria-label={`Remove ${name}`}
        disabled={items.length === 1}
        onClick={() => onChange(items.filter((_, n) => n !== at))}
      >
        ✕
      </button>
    </span>
  );
}

const itemBox = 'grid gap-1.5 rounded-lg border border-[#E2E8F0] p-2.5';
export const NEW_CARD: CardItem = { title: '', text: '', label: '', href: '', image: null };
export const NEW_PRICE: PriceItem = {
  name: '',
  price: '',
  per: '',
  text: '',
  points: '',
  label: '',
  href: '',
  recommended: false,
};

function CardsView({ node, selected, updateAttributes, editor, getPos }: ReactNodeViewProps) {
  const ctx = useContext(EditorContext);
  const items = (node.attrs.items as CardItem[]) ?? [];
  const [picking, setPicking] = useState<number | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const change = (i: number, p: Partial<CardItem>) =>
    updateAttributes({ items: items.map((x, n) => (n === i ? { ...x, ...p } : x)) });

  function picked(p: PickedImage) {
    const i = picking;
    setPicking(null);
    if (i === null) return;
    const card = (img: EditorImage) => ({
      id: img.id,
      path: img.path,
      alt: img.alt,
      width: img.width,
      height: img.height,
    });
    if ('image' in p) return change(i, { image: card(p.image) });
    const job = ctx?.uploads.start(p.file);
    if (!job) return;
    setBusy(i);
    void job.work
      .then((img) => {
        // The cards as they are now: words may have changed while it uploaded.
        const pos = getPos();
        const now = pos === undefined ? null : editor.state.doc.nodeAt(pos);
        if (pos === undefined || now?.type.name !== 'cards') return;
        const list = (now.attrs.items as CardItem[]).map((x, n) =>
          n === i ? { ...x, image: card(img) } : x,
        );
        editor.view.dispatch(
          editor.state.tr.setNodeMarkup(pos, null, { ...now.attrs, items: list }),
        );
      })
      .catch(() => {})
      .finally(() => setBusy(null));
  }

  return (
    <Frame
      label="Cards"
      selected={selected}
      tools={<LayoutSelect value={node.attrs.layout} onChange={updateAttributes} />}
    >
      <div className="grid gap-2.5 md:grid-cols-2">
        {items.map((x, i) => (
          <div key={i} className={itemBox}>
            <div className="flex items-center text-[12.5px] font-semibold text-[#475569]">
              Card {i + 1}
              <ItemTools
                items={items}
                at={i}
                name={`card ${i + 1}`}
                onChange={(next) => updateAttributes({ items: next })}
              />
            </div>
            {x.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={mediaUrl(x.image.path)}
                alt=""
                className="m-0 h-24 w-full rounded-md object-cover"
              />
            ) : null}
            <div className="flex">
              <button type="button" className={small} onClick={() => setPicking(i)}>
                {busy === i ? 'Uploading…' : x.image ? 'Change picture' : '+ Picture'}
              </button>
              {x.image ? (
                <button type="button" className={small} onClick={() => change(i, { image: null })}>
                  Remove picture
                </button>
              ) : null}
            </div>
            <Text
              label={`Title of card ${i + 1}`}
              placeholder="Title"
              value={x.title}
              onChange={(title) => change(i, { title })}
            />
            <Text
              area
              label={`Text of card ${i + 1}`}
              placeholder="Text"
              value={x.text}
              onChange={(text) => change(i, { text })}
            />
            <Text
              label={`Link of card ${i + 1}`}
              placeholder="Link (optional): /contact or https://…"
              value={x.href}
              onChange={(href) => change(i, { href })}
            />
            {linkHint(x.href)}
            <Text
              label={`Button of card ${i + 1}`}
              placeholder="Words on the button (blank: the title is the link)"
              value={x.label}
              onChange={(label) => change(i, { label })}
            />
          </div>
        ))}
      </div>
      <button
        type="button"
        className={`${small} mt-2`}
        onClick={() => updateAttributes({ items: [...items, NEW_CARD] })}
      >
        + Add a card
      </button>
      {picking !== null ? (
        <ImageDialog
          title="Picture on the card"
          onDone={picked}
          onCancel={() => setPicking(null)}
        />
      ) : null}
    </Frame>
  );
}

function PricingView({ node, selected, updateAttributes }: ReactNodeViewProps) {
  const services = useContext(EditorContext)?.page?.services ?? [];
  const items = (node.attrs.items as PriceItem[]) ?? [];
  const service = str(node.attrs.service);
  const change = (i: number, p: Partial<PriceItem>) =>
    updateAttributes({ items: items.map((x, n) => (n === i ? { ...x, ...p } : x)) });
  return (
    <Frame
      label="Pricing cards"
      selected={selected}
      tools={<LayoutSelect value={node.attrs.layout} onChange={updateAttributes} />}
    >
      <label className="grid gap-1 text-[12.5px] font-semibold text-[#475569]">
        Prices from
        <select
          value={service}
          onChange={(e) => updateAttributes({ service: e.target.value })}
          className={`${field} font-normal`}
        >
          <option value="">My own cards, written here</option>
          {services.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.name}: the prices saved in Content
            </option>
          ))}
          {service && !services.some((s) => s.slug === service) ? (
            <option value={service}>{service} (has no prices now)</option>
          ) : null}
        </select>
      </label>
      {service ? (
        <p className="m-0 mt-2 min-h-0 text-[13px]">
          Change a price once, in Admin → Content → Pricing, and it changes here too.
        </p>
      ) : (
        <>
          <div className="mt-2.5 grid gap-2.5 md:grid-cols-2">
            {items.map((x, i) => (
              <div key={i} className={itemBox}>
                <div className="flex items-center text-[12.5px] font-semibold text-[#475569]">
                  Price {i + 1}
                  <ItemTools
                    items={items}
                    at={i}
                    name={`price ${i + 1}`}
                    onChange={(next) => updateAttributes({ items: next })}
                  />
                </div>
                <Text
                  label={`Name of price ${i + 1}`}
                  placeholder="Name, such as Basic"
                  value={x.name}
                  onChange={(name) => change(i, { name })}
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <Text
                    label={`Amount of price ${i + 1}`}
                    placeholder="Price, such as $99"
                    value={x.price}
                    onChange={(price) => change(i, { price })}
                  />
                  <Text
                    label={`Unit of price ${i + 1}`}
                    placeholder="per month"
                    value={x.per}
                    onChange={(per) => change(i, { per })}
                  />
                </div>
                <Text
                  label={`Text of price ${i + 1}`}
                  placeholder="Who it is for (optional)"
                  value={x.text}
                  onChange={(text) => change(i, { text })}
                />
                <Text
                  area
                  label={`Points of price ${i + 1}`}
                  placeholder="What is included, one on each line"
                  value={x.points}
                  onChange={(points) => change(i, { points })}
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <Text
                    label={`Button of price ${i + 1}`}
                    placeholder="Words on the button"
                    value={x.label}
                    onChange={(label) => change(i, { label })}
                  />
                  <Text
                    label={`Link of price ${i + 1}`}
                    placeholder="Link: /contact"
                    value={x.href}
                    onChange={(href) => change(i, { href })}
                  />
                </div>
                {linkHint(x.href)}
                <label className="flex items-center gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    checked={x.recommended}
                    onChange={(e) =>
                      // Only one card can be the recommended one.
                      updateAttributes({
                        items: items.map((y, n) => ({
                          ...y,
                          recommended: n === i ? e.target.checked : false,
                        })),
                      })
                    }
                  />
                  Recommended
                </label>
              </div>
            ))}
          </div>
          <button
            type="button"
            className={`${small} mt-2`}
            onClick={() => updateAttributes({ items: [...items, NEW_PRICE] })}
          >
            + Add a price
          </button>
        </>
      )}
    </Frame>
  );
}

function BusinessesView({ node, selected, updateAttributes }: ReactNodeViewProps) {
  const page = useContext(EditorContext)?.page;
  const pick = (
    label: string,
    key: 'category' | 'city',
    all: string,
    list: { id: string; name: string }[] = [],
  ) => (
    <label className="grid gap-1 text-[12.5px] font-semibold text-[#475569]">
      {label}
      <select
        value={str(node.attrs[key])}
        onChange={(e) => updateAttributes({ [key]: e.target.value })}
        className={`${field} font-normal`}
      >
        <option value="">{all}</option>
        {list.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <Frame
      label="Businesses from the directory"
      selected={selected}
      tools={<LayoutSelect value={node.attrs.layout} onChange={updateAttributes} />}
    >
      <div className="grid gap-2.5 sm:grid-cols-3">
        {pick('Category', 'category', 'All categories', page?.categories)}
        {pick('City', 'city', 'All cities', page?.cities)}
        <label className="grid gap-1 text-[12.5px] font-semibold text-[#475569]">
          How many
          <select
            value={Number(node.attrs.count) || 6}
            onChange={(e) => updateAttributes({ count: Number(e.target.value) })}
            className={`${field} font-normal`}
          >
            {Array.from({ length: MAX_BUSINESSES }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="m-0 mt-2 min-h-0 text-[13px]">
        The page always shows live businesses. When none match, this part is left out.
      </p>
    </Frame>
  );
}

function ChildPagesView({ node, selected, updateAttributes }: ReactNodeViewProps) {
  return (
    <Frame
      label="Pages inside this page"
      selected={selected}
      tools={<LayoutSelect value={node.attrs.layout} onChange={updateAttributes} />}
    >
      <Text
        label="Heading over the pages"
        placeholder="Heading (optional)"
        value={str(node.attrs.heading)}
        onChange={(heading) => updateAttributes({ heading })}
      />
      <p className="m-0 mt-2 min-h-0 text-[13px]">
        Every published page you make inside this one appears here by itself.
      </p>
    </Frame>
  );
}

const TONE_LABEL = { tip: 'Tip', info: 'Information', warning: 'Warning' };

function CalloutView({ node, updateAttributes }: ReactNodeViewProps) {
  return (
    <NodeViewWrapper className="callout relative" data-tone={node.attrs.tone}>
      <select
        contentEditable={false}
        aria-label="Kind of box"
        value={node.attrs.tone}
        onChange={(e) => updateAttributes({ tone: e.target.value })}
        className="absolute top-1.5 right-1.5 cursor-pointer rounded border border-black/10 bg-white/80 px-1.5 py-0.5 text-[12px]"
      >
        {CALLOUT_TONES.map((t) => (
          <option key={t} value={t}>
            {TONE_LABEL[t]}
          </option>
        ))}
      </select>
      <NodeViewContent className="pr-24 [&_p:first-child]:mt-0" />
    </NodeViewWrapper>
  );
}

// ---------------------------------------------------------------------------

/**
 * A block with no text of its own. Copying inside the editor carries its
 * attributes as JSON; markup pasted from elsewhere never matches it.
 */
function atom(
  name: string,
  attrs: Record<string, unknown>,
  view: (p: ReactNodeViewProps) => ReactNode,
) {
  return Node.create({
    name,
    group: 'block',
    atom: true,
    draggable: true,
    addAttributes() {
      return Object.fromEntries(
        Object.entries(attrs).map(([k, v]) => [k, { default: v, rendered: false }]),
      );
    },
    parseHTML() {
      return [
        {
          tag: `div[data-block="${name}"]`,
          getAttrs: (el) => {
            try {
              const got = JSON.parse(el.getAttribute('data-attrs') ?? '{}');
              return Object.fromEntries(Object.keys(attrs).map((k) => [k, got[k] ?? attrs[k]]));
            } catch {
              return false;
            }
          },
        },
      ];
    },
    renderHTML({ node }) {
      return [
        'div',
        mergeAttributes({ 'data-block': name, 'data-attrs': JSON.stringify(node.attrs) }),
      ];
    },
    addNodeView() {
      return ReactNodeViewRenderer(view);
    },
  });
}

const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes() {
    return {
      tone: {
        default: 'tip',
        parseHTML: (el) => el.getAttribute('data-tone') ?? 'tip',
        renderHTML: (a) => ({ 'data-tone': a.tone }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-callout]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-callout': '' }), 0];
  },
  addNodeView() {
    return ReactNodeViewRenderer(CalloutView);
  },
});

/** A block switched off keeps its place in the text and is left out of the page. */
const HiddenBlocks = Extension.create({
  name: 'hiddenBlocks',
  addGlobalAttributes() {
    return [
      {
        types: [
          ...['paragraph', 'heading', 'bulletList', 'orderedList', 'blockquote', 'codeBlock'],
          ...['horizontalRule', 'table', 'callout', 'image', 'embed', 'button', 'cta', 'faq'],
          ...['cards', 'pricing', 'businesses', 'childPages', 'listing', 'authorBio'],
          'newsletter',
        ],
        attributes: { hidden: { default: false, rendered: false } },
      },
    ];
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations(state) {
            const off: Decoration[] = [];
            state.doc.forEach((node, pos) => {
              if (node.attrs.hidden) {
                off.push(Decoration.node(pos, pos + node.nodeSize, { class: 'part-hidden' }));
              }
            });
            return off.length ? DecorationSet.create(state.doc, off) : null;
          },
        },
      }),
    ];
  },
});

export const BLOCK_NODES = [
  HiddenBlocks,
  Callout,
  atom(
    'image',
    {
      id: null,
      path: '',
      alt: '',
      caption: '',
      width: null,
      height: null,
      size: 'full',
      uploadId: null,
    },
    ImageView,
  ),
  atom('embed', { url: '', caption: '' }, EmbedView),
  atom('button', { label: '', href: '' }, ButtonView),
  atom('cta', { heading: '', text: '', label: '', href: '' }, CtaView),
  atom('faq', { heading: '', items: [{ question: '', answer: '' }] }, FaqView),
  atom('cards', { layout: 'grid', items: [NEW_CARD, NEW_CARD] }, CardsView),
  atom('pricing', { layout: 'grid', service: '', items: [NEW_PRICE] }, PricingView),
  atom('businesses', { layout: 'grid', category: '', city: '', count: 6 }, BusinessesView),
  atom('childPages', { layout: 'grid', heading: '' }, ChildPagesView),
  atom('listing', { id: '', name: '' }, ListingView),
  atom('authorBio', {}, AuthorBioView),
  atom('newsletter', {}, NewsletterView),
];
