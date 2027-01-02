'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Before the page is measured, one line that is cut rather than broken in two. */
const useBrowserLayoutEffect = typeof window === 'undefined' ? () => undefined : useLayoutEffect;

/**
 * One line of items: as many as fit, and the rest handed to `more`. The items
 * that do not fit stay in the page, unseen, so that a wider window or a shorter
 * label can bring them back.
 */
export function FitRow({
  items,
  more,
  className,
  label,
}: {
  items: { key: string; node: ReactNode }[];
  /** Draws the button for the items from this number on. */
  more: (from: number) => ReactNode;
  className: string;
  label: string;
}) {
  const row = useRef<HTMLElement>(null);
  const [fit, setFit] = useState<number | null>(null);
  const count = items.length;

  useBrowserLayoutEffect(() => {
    const nav = row.current;
    if (!nav) return;
    const measure = () => {
      const room = nav.clientWidth;
      if (!room) return;
      const gap = parseFloat(getComputedStyle(nav).columnGap) || 0;
      const [button, ...cells] = [...nav.children].reverse() as HTMLElement[];
      const widths = cells.reverse().map((c) => c.getBoundingClientRect().width);
      const total = widths.reduce((sum, w) => sum + w + gap, -gap);
      if (total <= room + 0.5) return setFit(count);
      let used = button.getBoundingClientRect().width;
      let n = 0;
      while (n < widths.length && used + gap + widths[n] <= room) used += gap + widths[n++];
      // The first link always stays.
      setFit(Math.max(1, n));
    };
    const watch = new ResizeObserver(measure);
    watch.observe(nav);
    for (const child of nav.children) watch.observe(child);
    measure();
    return () => watch.disconnect();
  }, [count]);

  const shown = fit ?? count;
  // Measured against the header, which is the nearest positioned box: a box of
  // its own here would also hold the full-width panels of the big menus.
  const unseen = 'invisible absolute top-0 left-0';
  return (
    <nav
      ref={row}
      aria-label={label}
      className={`${className} ${fit === null ? 'overflow-hidden' : ''}`}
    >
      {items.map((item, i) => (
        <div key={item.key} className={`shrink-0 ${i < shown ? '' : unseen}`}>
          {item.node}
        </div>
      ))}
      <div className={`shrink-0 ${shown < count ? '' : unseen}`}>
        {more(shown < count ? shown : count)}
      </div>
    </nav>
  );
}
