import type { Metadata } from 'next';
import { Button } from '@/components/ui';
import { Icon, type IconName } from '@/components/icon';
import { PageParts, SiteHero, openSitePage } from '@/components/site-page';
import { seoMetadata } from '@/lib/seo';
import { getPageContent } from '@/lib/content/get';
import { lines, type SectionValues } from '@/lib/content/schema';
import type { PRICING_PAGE } from '@/lib/content/pages/company';
import { InlineMarkdown } from '@/components/markdown';
import { HighlightedHeading } from '@/components/company/highlighted';
import { dollars } from '@/lib/order';
import { quoteHref, servicePage, type ServicePage } from '@/lib/service-pages';
import { shownPages } from '@/lib/shown-pages';
import { getMoves } from '@/lib/site-settings';
import { PRICES_ID, getServicePrices, type ServicePrices } from '@/lib/service-pricing';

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
type Priced = { service: ServicePage; prices: ServicePrices | null };

const SEO = ['content-marketing', 'digital-marketing', 'link-building'];
const WEB = ['web-development', 'wordpress-development'];

/** The services with their names and addresses of today; a removed page has no card. */
async function priced(slugs: string[]): Promise<Priced[]> {
  const pages = shownPages(
    slugs.map((slug) => servicePage(slug)!),
    await getMoves(),
  );
  return Promise.all(
    pages.map(async (service) => ({ service, prices: await getServicePrices(service.slug) })),
  );
}

export default async function PricingPage() {
  await openSitePage('/pricing');
  const [{ hero, plans, seo, web, factors }, seoServices, webServices] = await Promise.all([
    getPageContent('pricing'),
    priced(SEO),
    priced(WEB),
  ]);
  const trail = [{ label: 'Home', href: '/' }, { label: 'Pricing' }];
  const parts = [
    { id: 'business-listing', c: plans },
    { id: 'seo-and-marketing', c: seo },
    { id: 'websites', c: web },
  ].filter((p) => p.c.visible);
  const lowest = [...seoServices, ...webServices]
    .map((s) => s.prices?.from ?? '')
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
          {parts.length > 1 ? (
            <nav aria-label="On this page" className="flex flex-wrap gap-2.5">
              {parts.map((p) => (
                <a
                  key={p.id}
                  href={`#${p.id}`}
                  className="rounded-full border border-white/30 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {p.c.jump}
                </a>
              ))}
            </nav>
          ) : null}
        </SiteHero>
      }
      bands={[
        {
          parts: ['plans', 'seo', 'web', 'factors'],
          className: 'container-page space-y-16 py-12 lg:py-16',
        },
      ]}
      parts={{
        plans: plans.visible ? <ListingPart c={plans} /> : null,
        seo: seo.visible ? (
          <Part id="seo-and-marketing" heading={seo.heading} intro={seo.intro}>
            {seoServices.map((s) => (
              <ServiceSummary key={s.service.slug} {...s} t={seo} />
            ))}
            <PlanCard
              icon="monitoring"
              name={seo.other_name}
              price={seo.other_price}
              body={seo.other_body}
              actions={[seo.other_primary, seo.other_secondary]}
            />
          </Part>
        ) : null,
        web: web.visible ? (
          <Part id="websites" heading={web.heading} intro={web.intro}>
            {webServices.map((s) => (
              <ServiceSummary key={s.service.slug} {...s} t={seo} />
            ))}
          </Part>
        ) : null,
        factors: factors.visible ? <FactorsSection c={factors} /> : null,
      }}
    />
  );
}

function Part({
  id,
  heading,
  intro,
  children,
}: {
  id: string;
  heading: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-24">
      <h2 id={`${id}-heading`} className="font-headline-md text-headline-md">
        {heading}
      </h2>
      {intro ? (
        <p className="mt-2 max-w-2xl leading-relaxed text-[var(--text-muted)]">
          <InlineMarkdown text={intro} />
        </p>
      ) : null}
      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">{children}</div>
    </section>
  );
}

function PlanCard({
  icon,
  name,
  price,
  body,
  points = [],
  actions,
}: {
  icon: IconName;
  name: string;
  price: string;
  body: string;
  points?: string[];
  /** The first is the main button; one without a label or an address is left out. */
  actions: { label: string; href: string }[];
}) {
  const shown = actions.filter((a) => a.label && a.href);
  return (
    <div className="surface-card flex min-w-0 flex-col p-6">
      <div className="bg-surface-container-low text-primary-container mb-4 flex h-12 w-12 items-center justify-center rounded-xl">
        <Icon name={icon} size={26} />
      </div>
      <h3 className="font-title-md text-title-md">{name}</h3>
      <p className="font-headline-sm text-headline-sm mt-1 wrap-break-word">{price}</p>
      <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">{body}</p>
      {points.length ? (
        <ul className="mt-4 space-y-2 text-sm">
          {points.map((pt, j) => (
            <li key={j} className="flex items-start gap-2">
              <Icon
                name="check_circle"
                size={18}
                className="text-primary-container mt-0.5 shrink-0"
              />
              <span>{pt}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {shown.length ? (
        <div className="mt-auto flex flex-wrap gap-3 pt-6">
          {shown.map((a, j) => (
            <Button key={j} href={a.href} variant={j ? 'ghost' : 'primary'}>
              {a.label}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ListingPart({ c }: { c: Content['plans'] }) {
  return (
    <Part id="business-listing" heading={c.heading} intro={c.intro}>
      {c.plans.map((p, i) => (
        <PlanCard
          key={i}
          icon={p.icon}
          name={p.name}
          price={p.price}
          body={p.body}
          points={lines(p.points)}
          actions={[p.primary, p.secondary]}
        />
      ))}
    </Part>
  );
}

/** One service's packages in short: the names and prices are the cards on its page. */
function ServiceSummary({ service, prices, t }: Priced & { t: Content['seo'] }) {
  return (
    <PlanCard
      icon={service.icon}
      name={service.name}
      price={prices ? `${t.from_label} ${prices.from}`.trim() : t.ask_price}
      body={prices?.intro ?? service.intro}
      points={prices?.cards.map((c) => `${c.name}: ${c.price} ${c.per}`)}
      actions={
        prices
          ? [{ label: t.packages_button, href: `${service.path}#${PRICES_ID}` }]
          : [{ label: t.ask_price, href: quoteHref(service.slug) }]
      }
    />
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
