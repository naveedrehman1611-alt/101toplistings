import Link from 'next/link';
import { Icon } from '@/components/icon';
import { InlineMarkdown } from '@/components/markdown';
import { PageHero } from '@/components/page-hero';
import { TermsList } from '@/components/pricing/price-cards';
import { getPageContent } from '@/lib/content/get';
import { getPolicy } from '@/lib/policies';
import { getSettings, settingText } from '@/lib/queries';
import { PRICES_ID, type PriceCard, type ServicePrices } from '@/lib/service-pricing';
import type { ServicePage } from '@/lib/service-pages';
import { whatsappNumber } from '@/lib/whatsapp';
import { OrderForm, OrderHeroBox, OrderProvider } from './order-view';

/** One package's order page, or (without a card) the "help me choose" page. */
export async function OrderPage({
  service,
  prices,
  card = null,
}: {
  service: ServicePage;
  prices: ServicePrices;
  card?: PriceCard | null;
}) {
  const [settings, serviceTerms, refunds, { prices: words }] = await Promise.all([
    getSettings(),
    getPolicy('service_terms'),
    getPolicy('refund_policy'),
    getPageContent('service_template'),
  ]);
  const ready = card?.facts.find((f) => /^ready in$/i.test(f.label))?.value;
  const noContract = card?.facts.some((f) => /^contract$/i.test(f.label));
  const ticks = card
    ? [
        'No payment now',
        ready
          ? `Ready in ${ready.charAt(0).toLowerCase()}${ready.slice(1)}`
          : noContract
            ? 'No contract, stop any month'
            : '',
        'You decide after you see the price',
      ].filter(Boolean)
    : ['No package chosen yet, and no charge for asking.'];
  const back = `${service.path}#${PRICES_ID}`;
  const policies = [
    { title: 'Service terms, full text', policy: serviceTerms },
    { title: 'Refund policy, full text', policy: refunds },
  ].flatMap((p) => (p.policy ? [{ title: p.title, policy: p.policy }] : []));

  return (
    <OrderProvider
      brand={settingText(settings, 'brand.name', 'RankYouSite') || 'RankYouSite'}
      service={{ slug: service.slug, name: service.name, path: service.path }}
      card={
        card
          ? {
              slug: card.slug,
              name: card.name,
              price: card.price,
              per: card.per,
              points: [...new Set(card.points)],
            }
          : null
      }
      extras={prices.extras}
      whatsapp={whatsappNumber(settings)}
      email={settingText(settings, 'contact.email').trim()}
    >
      <PageHero
        trail={[
          { label: 'Home', href: '/' },
          { label: service.name, href: service.path },
          { label: card?.name ?? 'Ask before you buy' },
        ]}
        eyebrow={service.name}
        heading={card?.name ?? 'Tell us the problem. We will tell you what fits.'}
        subheading={
          card
            ? `${card.body} Send your request and get the final price in writing.`.trim()
            : undefined
        }
        aside={<OrderHeroBox />}
      >
        {card ? (
          <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-white">
            <span className="font-display text-hero-green-light text-[40px] leading-none font-extrabold">
              {card.price}
            </span>
            <span className="font-semibold text-white/75">{card.per}</span>
          </p>
        ) : null}
        <ul className="mt-5 grid gap-2 text-sm font-medium text-white/85">
          {ticks.map((t) => (
            <li key={t} className="flex items-start gap-2">
              <Icon
                name="check_circle"
                size={18}
                className="text-hero-green-light mt-px shrink-0"
              />
              {t}
            </li>
          ))}
        </ul>
        <Link
          href={back}
          className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-white/75 hover:text-white hover:underline"
        >
          <Icon name="arrow_forward" size={16} className="rotate-180" />
          Back to {service.name} prices
        </Link>
      </PageHero>

      <OrderForm
        aside={
          prices.terms.length || policies.length ? (
            <div className="surface-card p-6">
              <h2 className="font-display text-on-surface text-lg font-extrabold">
                {card ? `Terms for ${card.name}` : words.terms_heading}
              </h2>
              <TermsList terms={prices.terms} />
              {policies.map(({ title, policy }) => (
                <details
                  key={policy.path}
                  className="group mt-4 border-t border-[var(--border)] pt-4"
                >
                  <summary className="text-on-surface flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold [&::-webkit-details-marker]:hidden">
                    {title}
                    <Icon
                      name="expand_more"
                      size={20}
                      className="shrink-0 transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <div className="mt-3 max-h-80 overflow-y-auto pr-2 text-[13px] leading-relaxed text-[var(--text-muted)]">
                    {policy.sections.map((c, i) => (
                      <div key={i} className="mt-4 first:mt-0">
                        <h3 className="text-on-surface font-bold">{c.heading}</h3>
                        {c.body.map((text, j) => (
                          <p key={j} className="mt-1.5">
                            <InlineMarkdown text={text} />
                          </p>
                        ))}
                      </div>
                    ))}
                    <Link
                      href={policy.path}
                      className="text-brand-700 mt-4 inline-block font-semibold hover:underline"
                    >
                      Open as a page
                    </Link>
                  </div>
                </details>
              ))}
            </div>
          ) : null
        }
      />
    </OrderProvider>
  );
}
