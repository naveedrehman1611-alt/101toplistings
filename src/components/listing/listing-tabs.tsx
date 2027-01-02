'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Links to the sections of the page, fixed under the header while they scroll
 * by. The page passes only sections it really shows. Plain anchors, so they
 * work without JavaScript; the script only marks the section being read.
 */
export function ListingTabs({
  tabs,
  label,
}: {
  tabs: { id: string; label: string }[];
  label: string;
}) {
  const [active, setActive] = useState(tabs[0]?.id);
  const listRef = useRef<HTMLUListElement>(null);
  const ids = tabs.map((t) => t.id).join(' ');

  useEffect(() => {
    const sections = ids.split(' ').flatMap((id) => document.getElementById(id) ?? []);
    let frame = 0;
    const update = () => {
      frame = 0;
      // The last section whose top has passed the line just under the tabs.
      const passed = sections.filter((s) => s.getBoundingClientRect().top <= 200);
      setActive((passed.at(-1) ?? sections[0])?.id);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [ids]);

  // Keep the marked tab in view on a phone, without moving the page itself.
  useEffect(() => {
    const list = listRef.current;
    const link = list?.querySelector<HTMLElement>('[aria-current]');
    if (list && link) list.scrollTo({ left: link.offsetLeft - 24 });
  }, [active]);

  if (tabs.length < 2) return null;

  return (
    <nav
      aria-label={label}
      className="bg-surface-bg sticky top-20 z-30 mt-6 border-b border-[var(--border)]"
    >
      <ul ref={listRef} className="container-page no-scrollbar relative flex gap-6 overflow-x-auto">
        {tabs.map((t) => (
          <li key={t.id} className="shrink-0">
            <a
              href={`#${t.id}`}
              aria-current={active === t.id ? 'true' : undefined}
              className={`font-label-md text-label-md focus-visible:ring-primary-container block border-b-2 px-1 py-3.5 transition-colors focus-visible:ring-2 focus-visible:outline-hidden focus-visible:ring-inset ${
                active === t.id
                  ? 'border-primary-container text-primary-container'
                  : 'text-on-surface hover:text-primary-container border-transparent'
              }`}
            >
              {t.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
