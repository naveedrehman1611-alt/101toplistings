import { cache } from 'react';
import type { IconName } from '@/components/icon';
import { getPageContent } from './content/get';
import { lines } from './content/schema';
import { slugify } from './form-data';
import { dollars } from './order';

/**
 * The prices saved in Admin → Content → Service prices, ready to draw. The
 * service page, /pricing and the order pages all read them here, so a price can
 * never differ from one page to another.
 */

export type PriceCard = {
  slug: string;
  icon: IconName;
  name: string;
  price: string;
  per: string;
  body: string;
  facts: { label: string; value: string }[];
  points: string[];
  button: string;
  recommended: boolean;
};

export type PriceExtra = { name: string; price: string };

export type ServicePrices = {
  /** The service's slug (lib/service-pages.ts). */
  service: string;
  heading: string;
  intro: string;
  /** The "from" price, falling back to the cheapest card. */
  from: string;
  cards: PriceCard[];
  extrasHeading: string;
  extras: PriceExtra[];
  terms: string[];
  footnote: string;
  promises: { value: string; label: string }[];
};

/** Splits "Label: value" or "Name | price" once; a line without the mark is all label. */
function pair(line: string, mark: string): [string, string] {
  const at = line.indexOf(mark);
  return at < 0 ? [line, ''] : [line.slice(0, at).trim(), line.slice(at + 1).trim()];
}

/** A card's "Label: value" lines. */
export const factLines = (text: string) =>
  lines(text).map((l) => {
    const [label, value] = pair(l, ':');
    return { label, value };
  });

/** Null for a service without prices, or whose prices are hidden in the admin. */
export const getServicePrices = cache(async function getServicePrices(
  service: string,
): Promise<ServicePrices | null> {
  const all = await getPageContent('service_pricing');
  if (!Object.hasOwn(all, service)) return null;
  const c = all[service as keyof typeof all];
  if (!c.visible) return null;

  const recommended = c.cards.findIndex((card) => card.recommended && card.name && card.price);
  const cards = c.cards.flatMap((card, i) =>
    card.name && card.price
      ? [
          {
            // A new card gets its address when it is saved; until then the preview shows it too.
            slug: card.slug || slugify(card.name) || `card-${i + 1}`,
            icon: card.icon,
            name: card.name,
            price: card.price,
            per: card.per,
            body: card.body,
            facts: factLines(card.facts),
            points: lines(card.points),
            button: card.button || 'Order now',
            recommended: i === recommended,
          },
        ]
      : [],
  );
  if (cards.length === 0) return null;

  const cheapest = [...cards]
    .filter((card) => dollars(card.price) !== null)
    .sort((a, b) => dollars(a.price)! - dollars(b.price)!)[0];
  return {
    service,
    heading: c.heading,
    intro: c.intro,
    from: c.from || cheapest?.price || '',
    cards,
    extrasHeading: c.extras_heading,
    extras: lines(c.extras).map((l) => {
      const [name, price] = pair(l, '|');
      return { name, price };
    }),
    terms: lines(c.terms),
    footnote: c.footnote,
    promises: c.promises.filter((p) => p.value && p.label),
  };
});

export const orderPath = (service: string, plan: string) => `/order/${service}/${plan}`;
export const orderHelpPath = (service: string) => `/order/${service}/help`;
/** Id of the price cards on a service page. */
export const PRICES_ID = 'prices';
