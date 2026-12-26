'use client';

import { useRef, useState } from 'react';

export type ShareLabels = { copy_link: string; copied: string; copy_failed: string };

/** Plain links to each site's own share page: no script from any of them runs here. */
export function ShareButtons({
  url,
  title,
  labels,
  dark = false,
}: {
  url: string;
  title: string;
  labels: ShareLabels;
  dark?: boolean;
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const field = useRef<HTMLInputElement>(null);
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const links = [
    { name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { name: 'X', href: `https://twitter.com/intent/tweet?url=${u}&text=${t}` },
    { name: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
    { name: 'WhatsApp', href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}` },
  ];
  const cls =
    'inline-flex h-10 items-center rounded-lg border border-[var(--border)] bg-white px-3.5 text-sm font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-container';

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setState('copied');
      window.setTimeout(() => setState('idle'), 3000);
    } catch {
      // The browser said no: show the link, selected, to copy by hand.
      setState('failed');
      requestAnimationFrame(() => field.current?.select());
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {links.map((l) => (
          <a
            key={l.name}
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Share on ${l.name}`}
            className={cls}
          >
            {l.name}
          </a>
        ))}
        <button type="button" onClick={copy} className={cls}>
          {state === 'copied' ? labels.copied : labels.copy_link}
        </button>
      </div>
      <p role="status" className="sr-only">
        {state === 'copied' ? labels.copied : ''}
      </p>
      {state === 'failed' ? (
        <label
          className={`mt-2 block text-sm ${dark ? 'text-white/80' : 'text-[var(--text-muted)]'}`}
        >
          {labels.copy_failed}
          <input
            ref={field}
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-1 h-10 w-full rounded-lg border border-[var(--border)] bg-white px-3 text-[var(--text)]"
          />
        </label>
      ) : null}
    </div>
  );
}
