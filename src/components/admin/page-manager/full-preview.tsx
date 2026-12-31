'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { btn } from '../kit';
import { toast } from '../toaster';

const SIZES = [
  ['Desktop', 0],
  ['Tablet', 820],
  ['Phone', 390],
] as const;

/**
 * The page as the website will show it, over the whole screen: real header,
 * footer and all, unsaved changes included. Nothing here is live.
 */
export function FullPreview({
  id,
  title,
  live,
  busy,
  onPublish,
  onClose,
}: {
  id: string;
  title: string;
  live: boolean;
  busy: string;
  onPublish: () => void;
  onClose: () => void;
}) {
  const [width, setWidth] = useState(0);
  const [away, setAway] = useState(false);
  const [turn, setTurn] = useState(0);
  const own = `/page-preview/${id}`;
  const back = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    back.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      from?.focus();
    };
  }, []);

  const loaded = useCallback(
    (frame: HTMLIFrameElement) => {
      const doc = frame.contentDocument;
      if (!doc) return;
      setAway(doc.location.pathname !== own);
      doc.addEventListener('keydown', (e) => {
        // Esc first closes a menu that is open in the page.
        if (e.key === 'Escape' && !doc.querySelector('[aria-expanded="true"]')) close.current();
      });
      doc.addEventListener(
        'submit',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          toast('Forms are not sent from the preview.');
        },
        true,
      );
    },
    [own],
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview of ${title}`}
      className="fixed inset-0 z-[70] flex flex-col bg-[#CBD5E1]"
    >
      <div className="flex flex-wrap items-center gap-2 bg-[#062347] px-4 py-2.5 text-white">
        <button ref={back} type="button" className={btn.secondary} onClick={onClose}>
          ← Back to editing
        </button>
        {away ? (
          <button
            type="button"
            className={btn.secondary}
            onClick={() => {
              setTurn((t) => t + 1);
              setAway(false);
            }}
          >
            Show “{title.slice(0, 30)}” again
          </button>
        ) : null}
        <p className="m-0 min-w-0 flex-1 truncate text-center text-[13px]">
          <b className="font-semibold">{title}</b>
          <span className="text-white/70">
            {' '}
            · Preview. {live ? 'Visitors still see the saved page.' : 'Visitors cannot see it yet.'}
          </span>
        </p>
        <div role="group" aria-label="Screen size" className="flex gap-1">
          {SIZES.map(([name, w]) => (
            <button
              key={name}
              type="button"
              aria-pressed={width === w}
              onClick={() => setWidth(w)}
              className="h-9 cursor-pointer rounded-lg border border-white/30 bg-transparent px-3 text-[13px] font-semibold text-white hover:bg-white/10 aria-pressed:bg-white aria-pressed:text-[#062347]"
            >
              {name}
            </button>
          ))}
        </div>
        <button type="button" disabled={Boolean(busy)} className={btn.primary} onClick={onPublish}>
          {busy || (live ? 'Save changes' : 'Publish')}
        </button>
      </div>
      <iframe
        key={turn}
        title={`Preview of ${title}`}
        src={`${own}?with=${id}`}
        onLoad={(e) => loaded(e.currentTarget)}
        style={{ width: width || '100%' }}
        className="mx-auto min-h-0 max-w-full flex-1 border-0 bg-white"
      />
    </div>
  );
}
