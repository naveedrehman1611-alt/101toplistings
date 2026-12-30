import Link from 'next/link';
import { Icon } from '@/components/icon';
import { HUB_BUTTON } from '@/components/services-hub/hub-cta-band';
import {
  PRICES_ID,
  orderHelpPath,
  orderPath,
  type PriceCard,
  type ServicePrices,
} from '@/lib/service-pricing';

/**
 * A service's price cards with the extras, the short terms and the "not sure"
 * box under them. Everything is in the page's HTML and works without JavaScript.
 */
export function PriceCards({ prices }: { prices: ServicePrices }) {
  const { cards, extras, terms, footnote } = prices;
  // One or two cards keep a card's width instead of stretching across the page.
  const width =
    cards.length === 1 ? 'mx-auto max-w-md' : cards.length === 2 ? 'mx-auto max-w-3xl' : '';

  return (
    <section
      id={PRICES_ID}
      aria-labelledby="sp-prices"
      className="bg-hero-strip scroll-mt-20 py-16 lg:py-20"
    >
      <div className="container-page">
        <div className="mx-auto max-w-2xl text-center">
          <h2
            id="sp-prices"
            className="font-display text-on-surface text-[26px] leading-tight font-extrabold sm:text-[32px]"
          >
            {prices.heading}
          </h2>
          {prices.intro ? (
            <p className="mt-3 text-base leading-relaxed text-[var(--text-muted)]">
              {prices.intro}
            </p>
          ) : null}
          <ul className="text-on-surface mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[13px] font-semibold">
            {['No payment now', 'Price in writing first', 'WhatsApp or email'].map((t) => (
              <li key={t} className="inline-flex items-center gap-1.5">
                <Icon name="check_circle" size={17} className="text-primary-container" />
                {t}
              </li>
            ))}
          </ul>
        </div>

        <div
          className={`mt-10 grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] items-stretch gap-6 ${width}`}
        >
          {cards.map((card) => (
            <Card key={card.slug} card={card} href={orderPath(prices.service, card.slug)} />
          ))}
        </div>
        {footnote ? (
          <p className="mx-auto mt-6 max-w-3xl text-center text-sm text-[var(--text-muted)]">
            {footnote}
          </p>
        ) : null}

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {extras.length ? (
            <div className="surface-card p-6">
              <h3 className="font-display text-on-surface text-lg font-extrabold">
                {prices.extrasHeading}
              </h3>
              <dl className="mt-3 divide-y divide-[var(--border)] text-sm">
                {extras.map((e) => (
                  <div key={e.name} className="flex items-baseline justify-between gap-4 py-2.5">
                    <dt className="min-w-0 wrap-break-word">{e.name}</dt>
                    <dd className="text-on-surface shrink-0 font-bold">{e.price}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
          {terms.length ? (
            <div className="surface-card p-6">
              <h3 className="font-display text-on-surface text-lg font-extrabold">
                Before you order
              </h3>
              <TermsList terms={terms} />
            </div>
          ) : null}
          <div
            className={`border-brand-200 bg-brand-50 flex flex-col items-start justify-center rounded-2xl border p-6 ${
              extras.length && terms.length ? 'lg:col-span-2' : ''
            }`}
          >
            <h3 className="font-display text-on-surface text-lg font-extrabold">
              Not sure which one you need?
            </h3>
            <p className="text-on-surface mt-2 text-sm leading-relaxed">
              Tell us the problem in your own words. We look at it and tell you which package fits,
              or if you need none. Asking is free.
            </p>
            <Link
              href={orderHelpPath(prices.service)}
              className={`${HUB_BUTTON} bg-hero-navy hover:bg-ink-800 focus-visible:outline-hero-navy! mt-4 text-white`}
            >
              <Icon name="chat" size={18} />
              Ask before you buy
            </Link>
          </div>
        </div>
      </div>
    </section>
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

function Card({ card, href }: { card: PriceCard; href: string }) {
  const navy = card.recommended;
  const muted = navy ? 'text-white/75' : 'text-[var(--text-muted)]';
  return (
    <article
      className={`relative flex min-w-0 flex-col rounded-2xl border p-6 ${
        navy
          ? 'bg-hero-navy border-hero-navy text-white shadow-[0_16px_40px_rgb(6_35_71/0.25)]'
          : 'text-on-surface border-[var(--border)] bg-white shadow-sm'
      }`}
    >
      {navy ? (
        <p className="bg-hero-green-light text-hero-navy absolute -top-3 left-6 rounded-full px-3 py-1 text-[11px] font-extrabold tracking-wide uppercase">
          Recommended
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
        <span className="font-display min-w-0 text-[38px] leading-none font-extrabold tracking-tight wrap-break-word">
          {card.price}
        </span>
        <span className={`text-sm font-semibold ${muted}`}>{card.per}</span>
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

      <Link
        href={href}
        // Order pages are not for search results, so crawlers need not follow.
        rel="nofollow"
        className={`${HUB_BUTTON} mt-auto w-full text-center ${
          navy
            ? 'bg-hero-green-light text-hero-navy hover:bg-white'
            : 'bg-primary-container hover:bg-primary focus-visible:outline-primary-container! text-white'
        }`}
      >
        {card.button}
        <Icon name="arrow_forward" size={18} />
      </Link>
    </article>
  );
}
