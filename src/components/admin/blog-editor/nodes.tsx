'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type ReactNodeViewProps,
} from '@tiptap/react';
import type { EditorImage } from '@/lib/blog-editor-actions';
import { CALLOUT_TONES, type FaqItem, type ImageSize } from '@/lib/blog-content';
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
export const EditorContext = createContext<{ uploads: Uploads; extras: BodyExtras } | null>(null);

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
    <Frame label="FAQ" selected={selected}>
      <div className="grid gap-3">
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

export const BLOCK_NODES = [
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
  atom('faq', { items: [{ question: '', answer: '' }] }, FaqView),
  atom('listing', { id: '', name: '' }, ListingView),
  atom('authorBio', {}, AuthorBioView),
  atom('newsletter', {}, NewsletterView),
];
