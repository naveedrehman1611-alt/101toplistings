'use client';

import { useEffect, useRef, useState } from 'react';
import { searchRelatedPosts, type RelatedChoice } from '@/lib/blog-editor-actions';
import { inputCls } from '../kit';

const MAX = 6;

/** Related posts, in the order they will be shown. Left empty, the site chooses them. */
export function RelatedField({
  id,
  postId,
  initial,
}: {
  id: string;
  postId: string | null;
  initial: RelatedChoice[];
}) {
  const [chosen, setChosen] = useState(initial);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<RelatedChoice[]>([]);
  const [error, setError] = useState('');
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let current = true;
    const t = setTimeout(() => {
      searchRelatedPosts(q, postId).then(
        (r) => {
          if (!current) return;
          setError(r.ok ? '' : r.error);
          if (r.ok) setFound(r.posts);
        },
        () => current && setError('The search did not work. Try again.'),
      );
    }, 200);
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [q, open, postId]);

  function change(next: RelatedChoice[]) {
    setChosen(next);
    box.current?.dispatchEvent(new Event('input', { bubbles: true }));
  }

  const choices = found.filter((f) => !chosen.some((c) => c.id === f.id));
  return (
    <div
      ref={box}
      className="flex flex-col gap-2"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      {chosen.length ? (
        <ol className="m-0 list-none space-y-1.5 p-0">
          {chosen.map((c) => (
            <li
              key={c.id}
              className="flex items-center gap-2 rounded-md bg-[#EFF4FF] px-2.5 py-1.5 text-[13px]"
            >
              <input type="hidden" name="related" value={c.id} />
              <span className="min-w-0 flex-1 truncate">
                {c.title}
                {c.is_published ? '' : ' (draft: not shown until published)'}
              </span>
              <button
                type="button"
                aria-label={`Remove ${c.title}`}
                onClick={() => change(chosen.filter((x) => x.id !== c.id))}
                className="cursor-pointer border-0 bg-transparent px-1 text-[#64748B] hover:text-[#B91C1C]"
              >
                ✕
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      {chosen.length < MAX ? (
        <div className="relative">
          <input
            id={id}
            value={q}
            autoComplete="off"
            placeholder="Search posts by title"
            className={inputCls}
            onFocus={() => setOpen(true)}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault();
              if (e.key === 'Escape') setOpen(false);
            }}
          />
          {open ? (
            <ul className="absolute inset-x-0 top-full z-20 m-0 mt-1 max-h-60 list-none overflow-y-auto rounded-lg border border-[#E2E8F0] bg-white p-1 shadow-lg">
              {choices.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => {
                      change([...chosen, c]);
                      setQ('');
                    }}
                    className="w-full cursor-pointer rounded border-0 bg-transparent px-2 py-1.5 text-left text-[13px] hover:bg-[#EFF4FF]"
                  >
                    {c.title}
                    {c.is_published ? '' : ' (draft)'}
                  </button>
                </li>
              ))}
              {choices.length ? null : (
                <li className="px-2 py-1.5 text-[13px] text-[#64748B]">
                  {error || 'No other post matches.'}
                </li>
              )}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
