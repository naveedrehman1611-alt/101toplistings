import type { Metadata } from 'next';
import { Button } from '@/components/ui';
import { Icon } from '@/components/icon';
import { Card, CardGrid, PriceGroup, PriceHead } from '@/components/pricing/price-cards';
import { PageParts, SiteHero, openSitePage, shownParts } from '@/components/site-page';
import { seoMetadata } from '@/lib/seo';
import { getPageContent } from '@/lib/content/get';
import { lines, type SectionValues } from '@/lib/content/schema';
import type { PRICING_PAGE } from '@/lib/content/pages/company';
import { InlineMarkdown } from '@/components/markdown';
import { HighlightedHeading } from '@/components/company/highlighted';
import { dollars } from '@/lib/order';
import { servicePage } from '@/lib/service-pages';
import { shownPages } from '@/lib/shown-pages';
import { factLines, getServicePrices } from '@/lib/service-pricing';
import { siteParts } from '@/lib/site-parts';
import { getMoves } from '@/lib/site-settings';

export const revalidate = 3600;

const TITLE = 'Pricing for Listings, SEO & Websites';
const DESCRIPTION =
  'List your business free, or see package prices for SEO, content, link building and websites. You get the final price in writing before you pay.';

export async function generateMetadata(): Promise<Metadata> {
  return seoMetadata('/pricing', {
    title: TITLE,
    description: DESCRIPTION,
    openGraph: { title: TITLE, description: DESCRIPTION },
    twitter: { card: 'summary_large_image', title: TITLE },
  });
}

type Sections = (typeof PRICING_PAGE)['sections'];
type Content = { [K in keyof Sections]: SectionValues<Sections[K]> };

/** The services with their names and addresses of today; a removed page has no prices here. */
async function pricedServices() {
  const pages = shownPages(
    siteParts('/pricing').flatMap((p) => servicePage(p.key) ?? []),
    await getMoves(),
  );
  const all = await Promise.all(
    pages.map(async (service) => ({ service, prices: await getServicePrices(service.slug) })),
  );
  return all.flatMap(({ service, prices }) => (prices ? [{ service, prices }] : []));
}

export default async function PricingPage() {
  await openSitePage('/pricing');
  const [{ hero, plans, other, factors }, { prices: words }, services, shown] = await Promise.all([
    getPageContent('pricing'),
    getPageContent('service_template'),
    pricedServices(),
    shownParts('/pricing'),
  ]);
  const trail = [{ label: 'Home', href: '/' }, { label: 'Pricing' }];
  const jumps = new Map(services.map((s) => [s.service.slug, s.service.name]));
  if (plans.visible) jumps.set('plans', plans.jump);
  if (other.visible) jumps.set('other', other.jump);
  const links = shown.flatMap((key) => (jumps.get(key) ? [{ key, label: jumps.get(key) }] : []));
  const lowest = services
    .filter((s) => shown.includes(s.service.slug))
    .map((s) => s.prices.from)
    .filter((p) => dollars(p) !== null)
    .sort((a, b) => dollars(a)! - dollars(b)!)[0];

  return (
    <PageParts
      route="/pricing"
      hero={
        <SiteHero
          route="/pricing"
          trail={trail}
          eyebrow={hero.eyebrow}
          heading={<HighlightedHeading c={hero} className="text-hero-green-light" />}
          subheading={hero.intro}
          stats={[
            { value: hero.stat_value, label: hero.stat_label },
            { value: lowest, label: hero.stat_from },
            { value: hero.stat3_value, label: hero.stat3_label },
          ].filter((s) => s.value && s.label)}
        >
          {links.length > 1 ? (
            <nav aria-label="On this page" className="flex flex-wrap gap-2.5">
              {links.map((l) => (
                <a
                  key={l.key}
                  href={`#${l.key}`}
                  className="rounded-full border border-white/30 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {l.label}
                </a>
              ))}
            </nav>
          ) : null}
        </SiteHero>
      }
      bands={[
        {
          parts: siteParts('/pricing').map((p) => p.key),
          className: 'bg-hero-strip py-16 lg:py-20',
          inside:
            'container-page [&>div+div]:mt-16 [&>div+div]:border-t [&>div+div]:border-[var(--border)] [&>div+div]:pt-16',
        },
      ]}
      parts={{
        plans: plans.visible ? <ListingPlans c={plans} label={words.recommended} /> : null,
        ...Object.fromEntries(
          services.map(({ service, prices }) => [
            service.slug,
            <PriceGroup key={service.slug} prices={prices} words={words} service={service} />,
          ]),
        ),
        other: other.visible ? <OtherServices c={other} /> : null,
        factors: factors.visible ? <FactorsSection c={factors} /> : null,
      }}
    />
  );
}

function ListingPlans({ c, label }: { c: Content['plans']; label: string }) {
  const plans = c.plans.filter((p) => p.name && p.price);
  const recommended = plans.findIndex((p) => p.recommended);
  return (
    <section id="plans" aria-labelledby="plans-heading" className="scroll-mt-28">
      <PriceHead id="plans-heading" heading={c.heading} intro={c.intro} />
      <CardGrid count={plans.length}>
        {plans.map((p, i) => (
          <Card
            key={i}
            card={{
              ...p,
              facts: factLines(p.facts),
              points: lines(p.points),
              recommended: i === recommended,
            }}
            label={label}
            actions={[p.primary, p.secondary]}
          />
        ))}
      </CardGrid>
    </section>
  );
}

/** The services without a package price. */
function OtherServices({ c }: { c: Content['other'] }) {
  return (
    <section
      id="other"
      aria-labelledby="other-heading"
      className="border-brand-200 bg-brand-50 flex scroll-mt-28 flex-col gap-6 rounded-2xl border p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between"
    >
      <div className="flex max-w-2xl min-w-0 items-start gap-4">
        <span className="text-primary-container grid size-11 shrink-0 place-items-center rounded-xl bg-white">
          <Icon name={c.icon} size={24} />
        </span>
        <div className="min-w-0">
          <h2
            id="other-heading"
            className="font-display text-on-surface text-xl leading-snug font-extrabold"
          >
            {c.heading}
          </h2>
          {c.price ? <p className="text-on-surface mt-1 font-bold">{c.price}</p> : null}
          {c.body ? (
            <p className="text-on-surface mt-2 text-sm leading-relaxed">
              <InlineMarkdown text={c.body} />
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-3">
        {[c.primary, c.secondary].map((a, i) =>
          a.label && a.href ? (
            <Button key={i} href={a.href} variant={i ? 'ghost' : 'primary'}>
              {a.label}
            </Button>
          ) : null,
        )}
      </div>
    </section>
  );
}

function FactorsSection({ c }: { c: Content['factors'] }) {
  return (
    <section aria-labelledby="pricing-factors">
      <h2 id="pricing-factors" className="font-headline-md text-headline-md">
        {c.heading}
      </h2>
      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
        {c.items.map((f, i) => (
          <div key={i} className="surface-card p-6">
            <h3 className="font-title-md text-title-md">{f.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
              <InlineMarkdown text={f.body} />
            </p>
          </div>
        ))}
      </div>
      {c.note ? (
        <p className="mt-6 text-sm text-[var(--text-muted)]">
          <InlineMarkdown text={c.note} linkClassName="text-brand-700 hover:underline" />
        </p>
      ) : null}
    </section>
  );
}
