'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState, type MouseEvent, type ReactNode } from 'react';
import { badgeCheckIcon, starIcon, storeIcon } from '@/components/icon-nodes';
import { SvgIcon } from '@/components/svg-icon';
import type { HomeCard, HomeList, HomeListings } from '@/lib/home-listings';
import { Carousel } from './carousel';

const PER_SLIDE = 6;

export type ListingTab = {
  list: HomeList;
  label: string;
  /** The directory with the same filter: opened without JavaScript, or in a new tab. */
  href: string;
  /** The link under the cards; null hides it. */
  viewAll: string | null;
};

/**
 * Filters over the homepage's listings. Each filter is a real link to the
 * directory; a plain click swaps the cards here instead. The first list is in
 * the page's HTML, the others are drawn when they are opened, so their pictures
 * are only fetched then.
 */
export function ListingTabs({
  tabs,
  cards,
  lists,
  featuredEmpty,
}: {
  tabs: ListingTab[];
  cards: HomeListings['cards'];
  lists: HomeListings['lists'];
  /** Shown under "Featured" while nothing is featured. */
  featuredEmpty: ReactNode;
}) {
  const [open, setOpen] = useState<HomeList>('all');
  const [said, setSaid] = useState('');
  const tab = tabs.find((t) => t.list === open) ?? tabs[0]!;
  const shown = lists[tab.list].flatMap((id) => cards[id] ?? []);
  const slides: HomeCard[][] = [];
  for (let i = 0; i < shown.length; i += PER_SLIDE) slides.push(shown.slice(i, i + PER_SLIDE));

  function onOpen(e: MouseEvent<HTMLAnchorElement>, next: ListingTab) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    const n = lists[next.list].length;
    setOpen(next.list);
    setSaid(`${next.label}: ${n} ${n === 1 ? 'business' : 'businesses'} shown`);
  }

  return (
    <>
      <nav
        aria-label="Filter these businesses"
        className="border-border-subtle mb-5 flex gap-x-5 overflow-x-auto border-b sm:gap-x-7 sm:pr-28"
      >
        {tabs.map((t) => (
          <Link
            key={t.list}
            href={t.href}
            prefetch={false}
            onClick={(e) => onOpen(e, t)}
            aria-current={t.list === tab.list ? 'true' : undefined}
            className={`focus-visible:outline-primary-container shrink-0 border-b-[3px] px-0.5 py-3 text-[15px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 sm:text-base ${
              t.list === tab.list
                ? 'border-primary-container text-brand-900'
                : 'text-on-surface-variant hover:text-on-surface border-transparent'
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <p role="status" className="sr-only">
        {said}
      </p>

      {shown.length > 0 ? (
        // Keyed by list, so another filter always starts on its first slide.
        <Carousel
          key={tab.list}
          label={`${tab.label} businesses`}
          slideClassName="basis-full"
          arrows
          arrowsAt="above"
          greenDot
        >
          {slides.map((slide, i) => (
            <ul
              key={i}
              // A full slide is as tall as the tallest one, so the dots sit right under it.
              className={`grid grid-cols-2 gap-2.5 pt-1 pb-2 sm:gap-3.5 lg:grid-cols-3 lg:gap-5 ${
                slide.length === PER_SLIDE ? 'h-full' : ''
              }`}
            >
              {slide.map((card) => (
                <li key={card.id} className="flex min-w-0">
                  <TabCard card={card} />
                </li>
              ))}
            </ul>
          ))}
        </Carousel>
      ) : (
        featuredEmpty
      )}

      {shown.length > 0 && tab.viewAll ? (
        <p className="mt-4 text-center">
          <Link
            href={tab.href}
            className="border-primary-container text-brand-900 hover:text-primary-container focus-visible:outline-primary-container inline-block border-b-[1.5px] py-1 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4"
          >
            {tab.viewAll}
          </Link>
        </p>
      ) : null}
    </>
  );
}

const BADGE =
  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] leading-[1.45] font-semibold shadow-xs sm:px-2.5 sm:py-1 sm:text-xs';

function TabCard({ card: c }: { card: HomeCard }) {
  const href = `/listing/${c.slug}`;
  return (
    <article className="group/card relative flex w-full flex-col overflow-hidden rounded-2xl border border-[#d6e0ef] bg-white shadow-sm transition-shadow duration-200 hover:shadow-lg">
      <div className="bg-surface-container-low relative h-[84px] shrink-0 overflow-hidden sm:h-[136px]">
        {c.cover ? (
          <Image
            src={c.cover}
            alt={`${c.name}${c.category ? ` – ${c.category}` : ''}${c.city ? ` in ${c.city}` : ''}`}
            fill
            sizes="(min-width: 1280px) 24rem, (min-width: 1024px) 33vw, 50vw"
            className="object-cover"
          />
        ) : (
          <div className="bg-hero-navy flex size-full items-center justify-center text-white/60">
            <SvgIcon node={storeIcon} size={38} />
          </div>
        )}
        {c.featured || c.verified || c.isNew ? (
          <ul className="absolute top-1.5 right-1.5 left-1.5 flex flex-wrap gap-1 sm:top-2.5 sm:right-2.5 sm:left-2.5 sm:gap-2">
            {c.featured ? (
              <li className={`${BADGE} bg-badge-gold text-on-surface`}>
                <SvgIcon node={starIcon} size={12} fill="currentColor" />
                Featured
              </li>
            ) : null}
            {c.verified ? (
              <li className={`${BADGE} bg-verified-teal text-white`}>
                <SvgIcon node={badgeCheckIcon} size={12} strokeWidth={2.25} />
                Verified
              </li>
            ) : null}
            {c.isNew ? <li className={`${BADGE} bg-primary-container text-white`}>New</li> : null}
          </ul>
        ) : null}
        {c.rating ? (
          <p className="text-on-surface absolute right-1.5 bottom-1.5 inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold shadow-xs sm:right-2.5 sm:bottom-2.5 sm:text-[13px]">
            <SvgIcon node={starIcon} size={13} fill="currentColor" className="text-badge-gold" />
            <span aria-hidden>
              {c.rating.average} ({c.rating.count})
            </span>
            <span className="sr-only">
              Rated {c.rating.average} out of 5 from {c.rating.count}{' '}
              {c.rating.count === 1 ? 'review' : 'reviews'}
            </span>
          </p>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col px-2.5 pb-3 sm:px-4 sm:pb-4">
        <div className="relative -mt-5 grid size-10 shrink-0 place-items-center overflow-hidden rounded-[10px] border border-[#d6e0ef] bg-white sm:-mt-[27px] sm:size-[54px] sm:rounded-[13px]">
          {c.logo ? (
            <Image
              src={c.logo}
              alt={`${c.name} logo`}
              fill
              sizes="54px"
              className="object-contain p-1"
            />
          ) : (
            <span
              aria-hidden
              className="font-display text-primary-container text-lg font-extrabold sm:text-xl"
            >
              {c.name.trim().charAt(0).toUpperCase()}
            </span>
          )}
        </div>
        {c.category ? (
          <p className="text-primary-container mt-1.5 text-[11px] font-semibold tracking-wide wrap-break-word uppercase sm:mt-2 sm:text-[13px]">
            {c.category}
          </p>
        ) : null}
        <h3 className="font-display text-on-surface group-hover/card:text-primary-container mt-0.5 text-sm leading-snug font-bold wrap-break-word transition-colors sm:text-[18px]">
          <Link
            href={href}
            prefetch={false}
            className="focus-visible:after:ring-primary-container outline-hidden after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-inset"
          >
            {c.name}
          </Link>
        </h3>
        {c.place ? (
          <p className="text-secondary mt-0.5 text-xs wrap-break-word sm:mt-1 sm:text-sm">
            {c.place}
          </p>
        ) : null}
      </div>

      {/* The whole card opens the listing; the phone line would not fit a phone's half card. */}
      <div className="hidden min-h-14 flex-wrap items-center gap-2 border-t border-[#d6e0ef] px-4 py-2.5 sm:flex">
        {c.phone ? (
          <p className="text-on-surface text-sm font-semibold whitespace-nowrap">
            <span className="sr-only">Phone: </span>
            {c.phone}
          </p>
        ) : null}
        <span
          aria-hidden
          className="text-on-surface group-hover/card:border-primary-container group-hover/card:text-primary-container ml-auto inline-flex h-9 items-center rounded-lg border border-[#d6e0ef] px-3.5 text-[13px] font-semibold transition-colors"
        >
          View Profile
        </span>
      </div>
    </article>
  );
}
