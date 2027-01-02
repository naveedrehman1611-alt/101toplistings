'use client';

import { useEffect, useRef, useState } from 'react';
import type { TocEntry } from '@/lib/blog-content';

/**
 * The article's headings as links. Beside the article on a computer, where the
 * section being read is marked; in a closed box above it on smaller screens.
 */
export function TableOfContents({
  entries,
  heading,
  variant,
}: {
  entries: TocEntry[];
  heading: string;
  variant: 'side' | 'box';
}) {
  const [active, setActive] = useState(entries[0]?.id);
  const list = useRef<HTMLOListElement>(null);
  const side = variant === 'side';

  useEffect(() => {
    if (!side) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      // The last heading that has passed under the site header.
      let current = entries[0]?.id;
      for (const e of entries) {
        const top = document.getElementById(e.id)?.getBoundingClientRect().top;
        if (top !== undefined && top <= 130) current = e.id;
      }
      // The end of the page: a short last section never reaches the top.
      const doc = document.documentElement;
      if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4) {
        current = entries[entries.length - 1]?.id;
      }
      setActive(current);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [entries, side]);

  // Keeps the marked line in view inside a long list, without moving the page.
  useEffect(() => {
    const box = list.current;
    const item = box?.querySelector<HTMLElement>('[aria-current]');
    if (!side || !box || !item) return;
    const above = item.offsetTop - box.offsetTop;
    if (above < box.scrollTop || above + item.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = above - box.clientHeight / 2;
    }
  }, [active, side]);

  if (!entries.length) return null;
  const top = Math.min(...entries.map((e) => e.level));
  const items = (
    <ol
      ref={list}
      className={`relative border-l-2 border-[var(--border)] text-sm ${
        side ? 'max-h-[calc(100vh-14rem)] overflow-y-auto' : 'mt-3'
      }`}
    >
      {entries.map((e) => (
        <li key={e.id}>
          <a
            href={`#${e.id}`}
            aria-current={side && active === e.id ? 'location' : undefined}
            style={{ paddingLeft: `${0.75 + (e.level - top) * 0.875}rem` }}
            className="aria-[current]:text-primary-container aria-[current]:border-primary-container hover:text-primary-container -ml-0.5 block border-l-2 border-transparent py-1.5 pr-2 leading-snug text-[var(--text-muted)] transition-colors aria-[current]:font-semibold"
          >
            {e.text}
          </a>
        </li>
      ))}
    </ol>
  );

  if (side) {
    return (
      <nav aria-label={heading} className="surface-card p-5">
        <h2 className="font-title-md text-title-md mb-3 text-[var(--text)]">{heading}</h2>
        {items}
      </nav>
    );
  }
  return (
    <details className="group surface-card p-5">
      <summary className="font-title-md text-title-md flex cursor-pointer list-none items-center justify-between text-[var(--text)] [&::-webkit-details-marker]:hidden">
        {heading}
        <span aria-hidden className="transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      <nav aria-label={heading}>{items}</nav>
    </details>
  );
}
