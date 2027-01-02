import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import { InlineMarkdown } from '@/components/markdown';
import { HUB_BUTTON } from '@/components/services-hub/hub-cta-band';
import { lines, type SectionValues } from '@/lib/content/schema';
import type { SERVICES_PAGES } from '@/lib/content/pages/services';
import {
  PRICES_ID,
  orderHelpPath,
  orderPath,
  type PriceCard,
  type PriceExtra,
  type ServicePrices,
} from '@/lib/service-pricing';

/*
 * The price cards. A service page shows its own, /pricing shows every service's,
 * and both draw them here. Everything is in the page's HTML and works without
 * JavaScript.
 */

/** Content → Service pages: shared labels → Words around the price cards. */
export type PriceWords = SectionValues<
  (typeof SERVICES_PAGES)['service_template']['sections']['prices']
>;

/** The cards of a service page with the extras, the terms and the "not sure" box under them. */
export function PriceCards({ prices, words }: { prices: ServicePrices; words: PriceWords }) {
  const { extras, terms } = prices;
  return (
    <section
      id={PRICES_ID}
      aria-labelledby="sp-prices"
      className="bg-hero-strip scroll-mt-20 py-16 lg:py-20"
    >
      <div className="container-page">
        <PriceHead
          id="sp-prices"
          heading={prices.heading}
          intro={prices.intro}
          ticks={words.ticks}
        />
        <ServiceCards prices={prices} words={words} />

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {extras.length ? (
            <div className="surface-card p-6">
              <Extras heading={prices.extrasHeading} extras={extras} />
            </div>
          ) : null}
          {terms.length ? (
            <div className="surface-card p-6">
              <h3 className="font-display text-on-surface text-lg font-extrabold">
                {words.terms_heading}
              </h3>
              <TermsList terms={terms} />
            </div>
          ) : null}
          {words.help_heading || words.help_button ? (
            <div
              className={`border-brand-200 bg-brand-50 flex flex-col items-start justify-center rounded-2xl border p-6 ${
                extras.length && terms.length ? 'lg:col-span-2' : ''
              }`}
            >
              <h3 className="font-display text-on-surface text-lg font-extrabold">
                {words.help_heading}
              </h3>
              <p className="text-on-surface mt-2 text-sm leading-relaxed">{words.help_body}</p>
              {words.help_button ? (
                <Link
                  href={orderHelpPath(prices.service)}
                  className={`${HUB_BUTTON} bg-hero-navy hover:bg-ink-800 focus-visible:outline-hero-navy! mt-4 text-white`}
                >
                  <Icon name="chat" size={18} />
                  {words.help_button}
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** One service's prices among the others on /pricing: the same cards, with the rest in short. */
export function PriceGroup({
  prices,
  words,
  service,
}: {
  prices: ServicePrices;
  words: PriceWords;
  /** With the name and address the page has now. */
  service: { name: string; path: string };
}) {
  const id = prices.service;
  const more = words.more.replaceAll('{service}', service.name).trim();
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-28">
      <PriceHead
        id={`${id}-heading`}
        name={service.name}
        heading={prices.heading}
        intro={prices.intro}
        ticks={words.ticks}
      />
      <ServiceCards prices={prices} words={words} />
      {prices.extras.length || prices.terms.length ? (
        <div className="surface-card mt-8 divide-y divide-[var(--border)]">
          {prices.extras.length ? (
            <div className="p-6">
              <Extras heading={prices.extrasHeading} extras={prices.extras} wide />
            </div>
          ) : null}
          {prices.terms.length ? (
            <details className="group px-6 py-5">
              <summary className="font-display text-on-surface flex cursor-pointer list-none items-center justify-between gap-3 text-base font-extrabold [&::-webkit-details-marker]:hidden">
                {words.terms_heading}
                <Icon
                  name="expand_more"
                  size={22}
                  className="shrink-0 transition-transform group-open:rotate-180"
                />
              </summary>
              <TermsList terms={prices.terms} />
            </details>
          ) : null}
        </div>
      ) : null}
      {more ? (
        <p className="mt-6 text-center text-sm">
          <Link
            href={service.path}
            className="text-brand-700 inline-flex items-center gap-1 font-semibold hover:underline"
          >
            {more}
            <Icon name="arrow_forward" size={16} />
          </Link>
        </p>
      ) : null}
    </section>
  );
}

export function PriceHead({
  id,
  name,
  heading,
  intro,
  ticks = '',
}: {
  id: string;
  /** Above the heading, where a page has the prices of several services. */
  name?: string;
  heading: string;
  intro: string;
  ticks?: string;
}) {
  const shown = lines(ticks);
  return (
    <div className="mx-auto max-w-2xl text-center">
      <h2
        id={id}
        className="font-display text-on-surface text-[26px] leading-tight font-extrabold text-balance sm:text-[32px]"
      >
        {name ? (
          <>
            <span className="text-brand-700 mb-2.5 block text-[13px] leading-snug tracking-[1.5px] uppercase">
              {name}
              <span className="sr-only">:</span>
            </span>{' '}
          </>
        ) : null}
        {heading}
      </h2>
      {intro ? (
        <p className="mt-3 text-base leading-relaxed text-[var(--text-muted)]">
          <InlineMarkdown text={intro} />
        </p>
      ) : null}
      {shown.length ? (
        <ul className="text-on-surface mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[13px] font-semibold">
          {shown.map((t, i) => (
            <li key={i} className="inline-flex items-center gap-1.5">
              <Icon name="check_circle" size={17} className="text-primary-container" />
              {t}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** One or two cards keep a card's width, and four stand in pairs or in one row. */
export function CardGrid({ count, children }: { count: number; children: ReactNode }) {
  const columns =
    count === 4
      ? 'sm:grid-cols-2 xl:grid-cols-4'
      : 'grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))]';
  const width = count === 1 ? 'mx-auto max-w-md' : count === 2 ? 'mx-auto max-w-3xl' : '';
  return <div className={`mt-10 grid items-stretch gap-6 ${columns} ${width}`}>{children}</div>;
}

function ServiceCards({ prices, words }: { prices: ServicePrices; words: PriceWords }) {
  return (
    <>
      <CardGrid count={prices.cards.length}>
        {prices.cards.map((card) => (
          <Card
            key={card.slug}
            card={card}
            label={words.recommended}
            actions={[
              // Order pages are not for search results, so crawlers need not follow.
              { label: card.button, href: orderPath(prices.service, card.slug), rel: 'nofollow' },
            ]}
          />
        ))}
      </CardGrid>
      {prices.footnote ? (
        <p className="mx-auto mt-6 max-w-3xl text-center text-sm text-[var(--text-muted)]">
          {prices.footnote}
        </p>
      ) : null}
    </>
  );
}

function Extras({
  heading,
  extras,
  wide = false,
}: {
  heading: string;
  extras: PriceExtra[];
  /** In columns, for a box as wide as the page. */
  wide?: boolean;
}) {
  return (
    <>
      <h3 className="font-display text-on-surface text-lg font-extrabold">{heading}</h3>
      <dl
        className={`mt-3 text-sm ${
          wide
            ? 'grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3 [&>div]:border-b [&>div]:border-[var(--border)]'
            : 'divide-y divide-[var(--border)]'
        }`}
      >
        {extras.map((e) => (
          <div key={e.name} className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="min-w-0 wrap-break-word">{e.name}</dt>
            <dd className="text-on-surface shrink-0 font-bold">{e.price}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

export function TermsList({ terms }: { terms: string[] }) {
  return (
    <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-[var(--text-muted)]">
      {terms.map((t, i) => (
        <li key={i} className="flex gap-2.5">
          <span aria-hidden className="bg-primary-container mt-2 size-1.5 shrink-0 rounded-full" />
          <span className="min-w-0">{t}</span>
        </li>
      ))}
    </ul>
  );
}

/** A card's buttons: the first fills its width, a second stands under it in outline. */
type CardAction = { label: string; href: string; rel?: string };

export function Card({
  card,
  label,
  actions,
}: {
  card: Omit<PriceCard, 'slug' | 'button'>;
  /** On the recommended card. */
  label: string;
  actions: CardAction[];
}) {
  const navy = card.recommended;
  const shown = actions.filter((a) => a.label && a.href);
  const muted = navy ? 'text-white/75' : 'text-[var(--text-muted)]';
  return (
    <article
      className={`relative flex min-w-0 flex-col rounded-2xl border p-6 ${
        navy
          ? 'bg-hero-navy border-hero-navy text-white shadow-[0_16px_40px_rgb(6_35_71/0.25)]'
          : 'text-on-surface border-[var(--border)] bg-white shadow-sm'
      }`}
    >
      {navy && label ? (
        <p className="bg-hero-green-light text-hero-navy absolute -top-3 left-6 rounded-full px-3 py-1 text-[11px] font-extrabold tracking-wide uppercase">
          {label}
        </p>
      ) : null}
      <div className="flex items-center gap-3">
        <span
          className={`grid size-11 shrink-0 place-items-center rounded-xl ${
            navy ? 'text-hero-green-light bg-white/10' : 'bg-brand-50 text-primary-container'
          }`}
        >
          <Icon name={card.icon} size={24} />
        </span>
        <h3 className="font-display min-w-0 text-lg leading-snug font-extrabold wrap-break-word">
          {card.name}
        </h3>
      </div>
      <p className="mt-5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        {/* A price in words, such as "Quote on request", is smaller to stay on one line. */}
        <span
          className={`font-display min-w-0 font-extrabold tracking-tight wrap-break-word ${
            card.price.length > 9 ? 'text-[26px] leading-[38px]' : 'text-[38px] leading-none'
          }`}
        >
          {card.price}
        </span>
        {card.per ? <span className={`text-sm font-semibold ${muted}`}>{card.per}</span> : null}
      </p>
      {card.body ? <p className={`mt-3 text-sm leading-relaxed ${muted}`}>{card.body}</p> : null}

      {card.facts.length ? (
        <dl
          className={`mt-5 divide-y rounded-xl px-4 text-[13px] ${
            navy ? 'divide-white/10 bg-white/5' : 'divide-[var(--border)] bg-[var(--surface-2)]'
          }`}
        >
          {card.facts.map((f, i) => (
            <div key={i} className="flex items-baseline justify-between gap-4 py-2.5">
              <dt className={muted}>{f.label}</dt>
              <dd className="min-w-0 text-right font-bold wrap-break-word">{f.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <ul className="mt-5 mb-6 space-y-2.5 text-sm leading-snug">
        {card.points.map((p, i) => (
          <li key={i} className="flex items-start gap-2.5">
            <Icon
              name="check_circle"
              size={18}
              className={`mt-px shrink-0 ${navy ? 'text-hero-green-light' : 'text-primary-container'}`}
            />
            <span className="min-w-0 wrap-break-word">{p}</span>
          </li>
        ))}
      </ul>

      {shown.length ? (
        <div className="mt-auto flex flex-col gap-2.5">
          {shown.map((a, i) => (
            <Link
              key={i}
              href={a.href}
              rel={a.rel}
              className={`${HUB_BUTTON} w-full text-center ${
                i
                  ? navy
                    ? 'border border-white/40 text-white hover:bg-white/10'
                    : 'border-primary-container text-primary-container hover:bg-brand-50 focus-visible:outline-primary-container! border'
                  : navy
                    ? 'bg-hero-green-light text-hero-navy hover:bg-white'
                    : 'bg-primary-container hover:bg-primary focus-visible:outline-primary-container! text-white'
              }`}
            >
              {a.label}
              {i ? null : <Icon name="arrow_forward" size={18} />}
            </Link>
          ))}
        </div>
      ) : null}
    </article>
  );
}
