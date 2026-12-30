/**
 * What a client asks for on an order page, in words: the message we receive, the
 * estimate and how payment works. Shared by the page (which shows them live) and
 * the server action (which writes the saved request), so both always agree.
 */

export type OrderCard = { name: string; price: string; per: string };
export type OrderExtra = { name: string; price: string };

export type OrderChoices = {
  /** Our own name, for the greeting. */
  brand: string;
  /** The service's name, such as "Content marketing". */
  service: string;
  /** Null on the help page, where no package is chosen yet. */
  card: OrderCard | null;
  skipped: string[];
  extras: OrderExtra[];
  need: string;
  business: string;
  name: string;
};

/** The figure in "$1,299"; null when the price is words, such as "Ask us". */
export function dollars(price: string): number | null {
  const m = /^\s*(?:US)?\$\s?(\d[\d,]*(?:\.\d+)?)/i.exec(price);
  return m ? Number(m[1].replaceAll(',', '')) : null;
}

export const isMonthly = (words: string) => /month/i.test(words);

/** "$35, one time", or "$799 and up, one time". */
export function priceText({ price, per }: Pick<OrderCard, 'price' | 'per'>): string {
  if (!per) return price;
  return /^and\b/i.test(per) ? `${price} ${per}` : `${price}, ${per}`;
}

const money = (n: number) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** One-time part of the choice; null for a monthly plan or a price in words. */
export function oneTimeTotal(card: OrderCard, extras: OrderExtra[]): number | null {
  const base = dollars(card.price);
  if (base === null || isMonthly(card.per)) return null;
  return extras.reduce((sum, e) => sum + (isMonthly(e.price) ? 0 : (dollars(e.price) ?? 0)), base);
}

/** "Your estimate: …"; null when the price is not a figure to add up. */
export function estimate(card: OrderCard, extras: OrderExtra[]): string | null {
  const base = dollars(card.price);
  if (base === null) return null;
  const monthly = extras.filter((e) => isMonthly(e.price));
  const once = extras.filter((e) => !isMonthly(e.price));
  // A price per page, or one written in words, can only be a starting figure.
  const andUp = once.some((e) => !/^\s*(?:US)?\$\s?[\d,.]+\s*$/i.test(e.price));

  let line: string;
  if (isMonthly(card.per)) {
    line = `${money(base)} per month`;
    const sum = once.reduce((n, e) => n + (dollars(e.price) ?? 0), 0);
    if (once.length) line += `, plus ${money(sum)}${andUp ? ' and up' : ''} one time`;
  } else {
    const up = andUp || /\band up\b/i.test(card.per);
    line = `${money(oneTimeTotal(card, extras) ?? base)}${up ? ' and up' : ''}, one time`;
  }
  if (monthly.length) {
    line += `, plus ${monthly.map((e) => `${lowerFirst(e.name)} at ${e.price}`).join(' and ')}`;
  }
  return `Your estimate: ${line}. We confirm it in writing.`;
}

/** The "How payment works" line. The full rules are in the service terms. */
export function paymentLine(card: OrderCard | null, extras: OrderExtra[]): string {
  if (!card) return 'We suggest a package first. You decide after you see the price.';
  if (isMonthly(card.per)) {
    return 'You pay at the start of each month. Stop any time by messaging us before the next month begins.';
  }
  const total = oneTimeTotal(card, extras);
  return total !== null && total < 100
    ? 'You pay the full amount once, before we start.'
    : 'You pay 50% to start, and 50% before we hand over the finished work.';
}

/** The request as we receive it, by WhatsApp or by email. */
export function orderMessage(c: OrderChoices): string {
  const list = (items: string[]) => items.join('; ');
  return [
    c.card
      ? `Hi ${c.brand}, I want ${c.card.name} (${priceText(c.card)}).`
      : `Hi ${c.brand}, please help me choose the right ${c.service} service.`,
    c.skipped.length ? `I do not need: ${list(c.skipped)}` : '',
    c.extras.length
      ? `Please add: ${list(c.extras.map((e) => (e.price ? `${e.name} (${e.price})` : e.name)))}`
      : '',
    c.need ? `What I need: ${c.need}` : '',
    c.business ? `My website or business: ${c.business}` : '',
    c.name ? `Name: ${c.name}` : '',
    c.card
      ? 'Please send me the final price and how I can pay.'
      : 'Please tell me what you suggest and the price.',
  ]
    .filter(Boolean)
    .join('\n');
}
