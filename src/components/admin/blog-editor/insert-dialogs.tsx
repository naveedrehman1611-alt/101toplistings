'use client';

import { useEffect, useState } from 'react';
import {
  saveBlogSnippet,
  searchBlogListings,
  type FoundListing,
  type Snippet,
} from '@/lib/blog-editor-actions';
import { EMBED_HELP, embedFor, type Block, type EmbedKind } from '@/lib/blog-content';
import { Dialog } from '../dialog';
import { btn, inputCls } from '../kit';

const TITLE: Record<EmbedKind, string> = {
  video: 'Add a video',
  audio: 'Add audio',
  social: 'Add a social media post',
};

const Problem = ({ children }: { children: string }) =>
  children ? (
    <p role="alert" className="text-[13px] font-semibold text-[#B91C1C]">
      {children}
    </p>
  ) : null;

/** A link is checked before its block goes in, so a wrong one never does. */
export function EmbedDialog({
  kind,
  onInsert,
  onCancel,
}: {
  kind: EmbedKind;
  onInsert: (url: string) => void;
  onCancel: () => void;
}) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  function insert() {
    if (embedFor(url)?.kind === kind) onInsert(url.trim());
    else setError(`This link cannot be used. ${EMBED_HELP[kind]}`);
  }
  return (
    <Dialog
      title={TITLE[kind]}
      body={EMBED_HELP[kind]}
      onCancel={onCancel}
      footer={
        <>
          <button type="button" className={btn.secondary} onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className={btn.primary} onClick={insert}>
            Insert
          </button>
        </>
      }
    >
      <input
        autoFocus
        value={url}
        aria-label="Link"
        placeholder="https://"
        className={inputCls}
        onChange={(e) => {
          setUrl(e.target.value);
          setError('');
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          insert();
        }}
      />
      <Problem>{error}</Problem>
    </Dialog>
  );
}

export function ListingDialog({
  onInsert,
  onCancel,
}: {
  onInsert: (l: FoundListing) => void;
  onCancel: () => void;
}) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<FoundListing[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!q.trim()) return;
    let current = true;
    const t = setTimeout(() => {
      searchBlogListings(q).then(
        (r) => {
          if (!current) return;
          setError(r.ok ? '' : r.error);
          setFound(r.ok ? r.listings : null);
        },
        () => current && setError('The search did not work. Try again.'),
      );
    }, 250);
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [q]);
  return (
    <Dialog
      title="Add a business listing card"
      onCancel={onCancel}
      footer={
        <button type="button" className={btn.secondary} onClick={onCancel}>
          Cancel
        </button>
      }
    >
      <input
        autoFocus
        value={q}
        aria-label="Business name"
        placeholder="Type a business name"
        className={inputCls}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
      />
      <ul className="m-0 max-h-64 list-none overflow-y-auto p-0">
        {(q.trim() ? (found ?? []) : []).map((l) => (
          <li key={l.id}>
            <button
              type="button"
              onClick={() => onInsert(l)}
              className="w-full cursor-pointer rounded-md border-0 bg-transparent px-2.5 py-2 text-left text-sm hover:bg-[#EFF4FF]"
            >
              {l.name}
            </button>
          </li>
        ))}
        {q.trim() && found?.length === 0 ? (
          <li className="px-2.5 py-2 text-[13px] text-[#64748B]">No live listing matches.</li>
        ) : null}
      </ul>
      <Problem>{error}</Problem>
    </Dialog>
  );
}

/** Keeps a block of this post to use again in others. */
export function SnippetDialog({
  block,
  onSaved,
  onCancel,
}: {
  block: Block;
  onSaved: (s: Snippet) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const r = await saveBlogSnippet(name, { type: 'doc', content: [block] }).catch(() => ({
      ok: false as const,
      error: 'The block could not be saved. Check your internet and try again.',
    }));
    setBusy(false);
    if (r.ok) onSaved(r.snippet);
    else setError(r.error);
  }
  return (
    <Dialog
      title="Save as a reusable block"
      body="It appears under Saved blocks in every post. Changing it here later does not change posts that already use it."
      onCancel={onCancel}
      footer={
        <>
          <button type="button" className={btn.secondary} onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className={btn.primary} disabled={busy} onClick={save}>
            {busy ? 'Saving…' : 'Save block'}
          </button>
        </>
      }
    >
      <input
        autoFocus
        value={name}
        maxLength={120}
        aria-label="Name"
        placeholder="Name, such as “Free audit box”"
        className={inputCls}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          void save();
        }}
      />
      <Problem>{error}</Problem>
    </Dialog>
  );
}
