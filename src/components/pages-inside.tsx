'use client';

import { usePathname } from 'next/navigation';
import { PageCards, type PageCard } from '@/components/blog/blocks';

/** The pages made inside one of the website's own pages, by its address. */
export type InsideCards = Record<string, { name: string; cards: PageCard[] }>;

/**
 * On a page of the website itself, the pages made inside it (Admin → Pages),
 * under its own content. It reads the address on the client, like SiteChrome, so
 * that every page gets its cards from one place and stays static.
 */
export function PagesInside({ pages }: { pages: InsideCards }) {
  const here = pages[usePathname()];
  if (!here) return null;
  return (
    <div className="container-page [&_h2]:font-display py-12 [&_h2]:m-0 [&_h2]:text-2xl [&_h2]:font-bold">
      <PageCards pages={here.cards} layout="grid" heading={`More about ${here.name}`} />
    </div>
  );
}
