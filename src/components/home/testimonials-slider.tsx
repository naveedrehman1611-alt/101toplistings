'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/icon';

/**
 * A row of cards that scrolls sideways, with previous and next buttons under
 * it. Every card is in the page's HTML, so search engines read them all.
 */
export function TestimonialsSlider({ label, children }: { label: string; children: ReactNode }) {
  const track = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setAt({
      start: el.scrollLeft <= 8,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8,
    });
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    el.addEventListener('scroll', measure, { passive: true });
    return () => {
      resize.disconnect();
      el.removeEventListener('scroll', measure);
    };
  }, [measure]);

  function move(direction: 1 | -1) {
    const el = track.current;
    const card = el?.children[0] as HTMLElement | undefined;
    if (!el || !card) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({
      left: direction * (card.offsetWidth + 24),
      behavior: still ? 'auto' : 'smooth',
    });
  }

  const button =
    'grid size-12 place-items-center rounded-full border border-[var(--border)] bg-white text-on-surface transition-colors hover:border-primary-container hover:bg-primary-container hover:text-white focus-visible:ring-2 focus-visible:ring-primary-container focus-visible:ring-offset-2 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-40';

  return (
    <div>
      <ul
        ref={track}
        aria-label={label}
        tabIndex={at.start && at.end ? undefined : 0}
        className="no-scrollbar flex snap-x snap-mandatory scroll-px-1 gap-6 overflow-x-auto overscroll-x-contain px-1 py-2"
      >
        {children}
      </ul>
      {at.start && at.end ? null : (
        <div className="mt-8 flex justify-center gap-3">
          <button
            type="button"
            className={button}
            disabled={at.start}
            onClick={() => move(-1)}
            aria-label="Previous testimonials"
          >
            <Icon name="arrow_forward" size={22} className="rotate-180" />
          </button>
          <button
            type="button"
            className={button}
            disabled={at.end}
            onClick={() => move(1)}
            aria-label="Next testimonials"
          >
            <Icon name="arrow_forward" size={22} />
          </button>
        </div>
      )}
    </div>
  );
}
