import Link from 'next/link';
import type { ReactNode } from 'react';
import { getSettings } from '@/lib/queries';
import { Icon } from '@/components/icon';
import { JsonLd } from '@/components/json-ld';
import { InlineMarkdown } from '@/components/markdown';
import { PriceCards } from '@/components/pricing/price-cards';
import { ProjectsSection } from '@/components/projects/project-card';
import { getProjects } from '@/lib/projects';
import { HubSectionHeader } from '@/components/services-hub/hub-section-header';
import { HubCtaBand, HUB_BUTTON } from '@/components/services-hub/hub-cta-band';
import { ServiceCard } from '@/components/services-hub/service-card';
import { WhatsAppCta } from '@/components/services-hub/whatsapp-cta';
import { PageParts, SiteHero, hiddenParts, type Band } from '@/components/site-page';
import { getPageContent } from '@/lib/content/get';
import { serviceKey } from '@/lib/content/pages/services';
import {
  DEFAULT_AREA_SERVED,
  WEB_DEVELOPMENT_BASE,
  quoteHref,
  servicePage,
  type ServicePage,
} from '@/lib/service-pages';
import { PRICES_ID, getServicePrices, type ServicePrices } from '@/lib/service-pricing';
import { dollars, isMonthly } from '@/lib/order';
import { hubTitle } from '@/lib/services-hub';
import { moved } from '@/lib/moves';
import { shownPages } from '@/lib/shown-pages';
import { getMoves } from '@/lib/site-settings';
import { SITE_URL } from '@/lib/supabase';
import { whatsappHref, whatsappNumber } from '@/lib/whatsapp';

/** What stands on one background: the first cards, and the links at the end. */
const BANDS: Band[] = [
  {
    parts: ['included', 'sub_services', 'technologies'],
    className: 'bg-white py-16 lg:py-20',
    inside: 'container-page space-y-16',
  },
  {
    parts: ['related', 'guides'],
    className: 'bg-hero-strip py-16 lg:py-20',
    inside: 'container-page space-y-12',
  },
];

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Offers for the Service schema: the same names and prices as the cards on the page. */
function priceSchema(prices: ServicePrices, url: string) {
  const offers = prices.cards.flatMap((c) => {
    const price = dollars(c.price);
    if (price === null) return [];
    const spec = isMonthly(c.per)
      ? { '@type': 'UnitPriceSpecification', price, priceCurrency: 'USD', unitCode: 'MON' }
      : /\band up\b/i.test(c.per)
        ? { '@type': 'PriceSpecification', minPrice: price, priceCurrency: 'USD' }
        : null;
    return [
      {
        '@type': 'Offer',
        name: c.name,
        url: `${url}#${PRICES_ID}`,
        ...(spec ? { priceSpecification: spec } : { price, priceCurrency: 'USD' }),
      },
    ];
  });
  return offers.length ? { offers } : {};
}

/**
 * Shared layout for the SEO service pages, /digital-marketing and the web
 * development pages, in the style of the /seo-services hub: navy hero, white
 * "What's included" cards, a numbered process, a native <details> FAQ (no client
 * JS), related hub cards and the green CTA band. `extra` holds parts of one page
 * only, by their key in lib/site-parts.ts; they share the band of "What's
 * included". Web development pages swap the SEO audit buttons for a WhatsApp
 * chat, since their visitors want a quote.
 *
 * The copy comes from Admin → Content: this page's own section under "Service
 * pages" (keyed by slug) and the shared labels under "Service pages: shared
 * labels". Name, path, hub, related slugs and meta stay in
 * src/lib/service-pages.ts, since routing, menus and SEO read them too. The
 * content reads are cached per request, so every page shares one query.
 */
export async function ServicePageView({
  page,
  extra = {},
  extraSlugs = [],
  directory = [],
}: {
  page: ServicePage;
  extra?: Record<string, ReactNode>;
  /**
   * Services `extra` already shows as cards. They are left out of "Related
   * services", which would otherwise repeat their card headings on the page.
   */
  extraSlugs?: string[];
  /** Matching directory categories, for industry pages (src/lib/service-directory.ts). */
  directory?: { label: string; href: string }[];
}) {
  const [pages, t, hub, settings, saved, projects, projectWords, moves, hidden] = await Promise.all(
    [
      getPageContent('service'),
      getPageContent('service_template'),
      getPageContent('seo_services'),
      getSettings(),
      getServicePrices(page.slug),
      page.path === WEB_DEVELOPMENT_BASE ? getProjects() : [],
      getPageContent('projects'),
      getMoves(),
      hiddenParts(page.path),
    ],
  );
  // Hidden on this page, they are not offered in its hero or its schema either.
  const prices = hidden.has('prices') ? null : saved;
  const path = moved(page.path, moves);
  const name = moves.names.get(page.path) ?? page.name;
  // Every service has a section; the fallbacks only cover a slug added without one.
  const c = pages[serviceKey(page.slug)] as (typeof pages)[string] | undefined;
  const h1 = c?.h1 ?? page.h1;
  const intro = c?.intro ?? page.intro;
  const tag = c?.tag ?? page.tag;
  const cta = c?.cta ?? { label: page.ctaLabel, href: page.ctaHref };
  const includes = c?.includes ?? page.includes;
  const steps = c?.steps ?? page.steps ?? [];
  const faq = (c?.faq ?? page.faq).filter((f) => f.q.trim() && f.a.trim());
  const guides = c?.guides.map((g) => g.link) ?? page.guides;
  const tagOf = (s: ServicePage) =>
    (pages[serviceKey(s.slug)] as (typeof pages)[string] | undefined)?.tag ?? s.tag;

  const isMarketing = page.slug === 'digital-marketing';
  const isWeb = page.category === 'web';
  const isWebLanding = isWeb && page.path === WEB_DEVELOPMENT_BASE;
  const home = { label: t.hero.crumb_home, href: '/' };
  const trail = isMarketing
    ? [home, { label: t.hero.crumb_marketing }]
    : isWebLanding
      ? [home, { label: t.hero.crumb_web }]
      : isWeb
        ? [home, { label: t.hero.crumb_web, href: WEB_DEVELOPMENT_BASE }, { label: name }]
        : [home, { label: t.hero.crumb_hub, href: '/seo-services' }, { label: name }];
  const service = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name,
    serviceType: name,
    description: page.description,
    url: `${SITE_URL}${path}`,
    provider: { '@id': `${SITE_URL}/#organization` },
    areaServed: page.areaServed ?? DEFAULT_AREA_SERVED,
    ...(prices ? priceSchema(prices, `${SITE_URL}${path}`) : {}),
  };
  const related = shownPages(
    page.related.flatMap((slug) => (extraSlugs.includes(slug) ? [] : (servicePage(slug) ?? []))),
    moves,
  );
  // /digital-marketing and the web development landing page head their own
  // groups rather than sit in a hub section, so they keep their own tag.
  const eyebrow = isMarketing || isWebLanding ? tag : hubTitle(hub, page.hub) || tag;
  const isAudit = cta.href === moved('/seo-audit', moves);
  const whatsapp = isWeb
    ? whatsappHref(
        whatsappNumber(settings),
        t.hero.whatsapp_message.replaceAll('{service}', name).trim() || undefined,
      )
    : '';
  // What we promise, never a count of what is on the page.
  const stats = (
    prices?.promises.length
      ? prices.promises
      : [
          {
            value: t.hero.tile1_value,
            label: isWeb ? t.hero.tile1_label_web : t.hero.tile1_label,
          },
          { value: t.hero.tile2_value, label: t.hero.tile2_label },
          { value: t.hero.tile3_value, label: t.hero.tile3_label },
        ]
  ).filter((s) => s.value && s.label);
  const showIncluded = t.included.visible && includes.length > 0;
  const showRelated = t.related.visible && related.length > 0;
  const links = [...directory, ...guides];
  const showGuides = t.guides.visible && links.length > 0;

  return (
    <>
      <JsonLd data={service} />
      <PageParts
        route={page.path}
        hero={
          <SiteHero
            route={page.path}
            trail={trail}
            eyebrow={eyebrow}
            heading={h1}
            subheading={intro}
            stats={stats}
          >
            <div className="mt-2 flex flex-wrap gap-3">
              {prices && t.hero.prices_button ? (
                <a
                  href={`#${PRICES_ID}`}
                  className={`${HUB_BUTTON} bg-hero-green-light text-hero-navy hover:bg-white`}
                >
                  <Icon name="sell" size={18} />
                  {t.hero.prices_button.replaceAll('{price}', prices.from).trim()}
                </a>
              ) : null}
              <Link
                href={cta.href}
                className={`${HUB_BUTTON} bg-primary-container hover:bg-primary text-white`}
              >
                <Icon name={isAudit ? t.hero.audit_icon : t.hero.quote_icon} size={18} />
                {cta.label}
              </Link>
              {/* On web pages the second button is a WhatsApp chat. Elsewhere it offers
              whichever of audit and quote the first one doesn't. */}
              {isWeb ? (
                t.hero.whatsapp_button ? (
                  <WhatsAppCta href={whatsapp} label={t.hero.whatsapp_button} />
                ) : null
              ) : isAudit ? (
                <Link
                  href={quoteHref(page.slug)}
                  className={`${HUB_BUTTON} border border-white/40 text-white hover:bg-white/10`}
                >
                  <Icon name={t.hero.quote_icon} size={18} />
                  {t.hero.quote_button}
                </Link>
              ) : (
                <Link
                  href={t.hero.audit_button.href}
                  className={`${HUB_BUTTON} border border-white/40 text-white hover:bg-white/10`}
                >
                  <Icon name={t.hero.audit_icon} size={18} />
                  {t.hero.audit_button.label}
                </Link>
              )}
            </div>
          </SiteHero>
        }
        bands={BANDS}
        // The questions are for readers only: see the note on ServicePage.faq.
        faq={{
          part: 'faq',
          items: faq.map((f) => ({ question: f.q, answer: f.a })),
          schema: false,
        }}
        parts={{
          ...extra,
          included: showIncluded ? (
            <section aria-labelledby="sp-included">
              <HubSectionHeader
                id="sp-included"
                icon={page.icon}
                title={t.included.heading}
                count={plural(includes.length, t.included.count_one, t.included.count_many)}
              />
              <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {includes.map((item, i) => (
                  <li
                    key={`${i}-${item.title}`}
                    className="border-border-subtle hover:border-primary-container before:bg-primary-container relative flex flex-col gap-2.5 overflow-hidden rounded-xl border-[1.5px] bg-white px-5 py-[22px] transition duration-200 before:absolute before:inset-x-0 before:top-0 before:h-[3px] before:origin-left before:scale-x-0 before:transition-transform before:duration-200 hover:shadow-[0_4px_20px_rgb(12_130_38/0.12)] hover:before:scale-x-100 motion-safe:hover:-translate-y-0.5"
                  >
                    <Icon
                      name={t.included.card_icon}
                      size={22}
                      className="text-primary-container"
                    />
                    <h3 className="font-display text-on-surface text-[15px] leading-snug font-bold">
                      {item.title}
                    </h3>
                    <p className="text-[13px] leading-[1.65] text-[var(--text-muted)]">
                      <InlineMarkdown text={item.body} />
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null,
          prices: prices ? <PriceCards prices={prices} words={t.prices} /> : null,
          projects:
            t.projects.visible && projects.some((p) => p.on_web) ? (
              <ProjectsSection
                id="sp-projects"
                heading={t.projects.heading_web}
                projects={projects.filter((p) => p.on_web)}
                labels={projectWords.labels}
                place="web"
                more={t.projects.more}
                className="bg-white"
              />
            ) : null,
          steps:
            t.steps.visible && steps.length > 0 ? (
              <section
                aria-labelledby="sp-steps"
                className={`${prices ? 'bg-white' : 'bg-hero-strip'} py-16 lg:py-20`}
              >
                <div className="container-page">
                  <HubSectionHeader
                    id="sp-steps"
                    icon={t.steps.icon}
                    title={t.steps.heading}
                    count={plural(steps.length, t.steps.count_one, t.steps.count_many)}
                  />
                  <ol
                    className={`grid gap-x-6 gap-y-10 md:grid-cols-2 ${
                      steps.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
                    }`}
                  >
                    {steps.map((s, i) => (
                      <li
                        key={`${i}-${s.title}`}
                        // Thin rule from the number to the next step, desktop only.
                        className="lg:after:bg-brand-200 relative lg:after:absolute lg:after:top-5 lg:after:right-[-24px] lg:after:left-16 lg:after:h-0.5 lg:last:after:hidden"
                      >
                        <span
                          aria-hidden="true"
                          className="font-display text-primary-container block text-[40px] leading-none font-extrabold"
                        >
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <h3 className="font-display text-on-surface mt-4 text-[17px] leading-snug font-bold">
                          <span className="sr-only">Step {i + 1}: </span>
                          {s.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                          <InlineMarkdown text={s.body} />
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>
              </section>
            ) : null,
          faq:
            t.faq.visible && faq.length > 0 ? (
              <section aria-labelledby="sp-faq" className="bg-white py-16 lg:py-20">
                <div className="container-page">
                  <HubSectionHeader
                    id="sp-faq"
                    icon={t.faq.icon}
                    title={t.faq.heading}
                    count={plural(faq.length, t.faq.count_one, t.faq.count_many)}
                  />
                  {/* Visible only: no FAQPage markup (see the note on ServicePage.faq). */}
                  <div className="grid max-w-3xl gap-3">
                    {faq.map((item, i) => (
                      <details
                        key={`${i}-${item.q}`}
                        open={i === 0}
                        className="group border-border-subtle open:border-brand-200 rounded-xl border-[1.5px] bg-white transition-colors"
                      >
                        <summary className="focus-visible:outline-primary-container flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl px-5 py-4 focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
                          <h3 className="font-display text-on-surface text-[15px] leading-snug font-bold">
                            {item.q}
                          </h3>
                          <Icon
                            name="expand_more"
                            size={22}
                            className="text-primary-container shrink-0 transition-transform duration-200 group-open:rotate-180"
                          />
                        </summary>
                        <p className="px-5 pb-5 text-sm leading-relaxed text-[var(--text-muted)]">
                          <InlineMarkdown text={item.a} />
                        </p>
                      </details>
                    ))}
                  </div>
                </div>
              </section>
            ) : null,
          related: showRelated ? (
            <section aria-labelledby="sp-related">
              <HubSectionHeader
                id="sp-related"
                icon={t.related.icon}
                title={t.related.heading}
                count={plural(related.length, t.related.count_one, t.related.count_many)}
              />
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {related.map((s) => (
                  <ServiceCard
                    key={s.slug}
                    service={s}
                    tag={tagOf(s)}
                    learnMore={t.related.learn_more}
                  />
                ))}
              </div>
            </section>
          ) : null,
          guides: showGuides ? (
            <section aria-labelledby="sp-guides">
              <h2
                id="sp-guides"
                className="font-display text-on-surface text-lg leading-tight font-extrabold"
              >
                {directory.length > 0 ? t.guides.heading_directory : t.guides.heading}
              </h2>
              <ul className="mt-4 flex flex-wrap gap-3">
                {links.map((g, i) => (
                  <li key={`${i}-${g.href}`}>
                    <Link
                      href={g.href}
                      className="border-border-subtle hover:border-primary-container hover:bg-brand-50 text-primary-container focus-visible:outline-primary-container inline-flex items-center gap-1.5 rounded-full border-[1.5px] bg-white px-4 py-2 text-[13px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      {g.label}
                      <Icon name="arrow_forward" size={16} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null,
          cta: isWeb ? (
            t.web_cta.visible ? (
              <HubCtaBand
                heading={t.web_cta.heading}
                body={t.web_cta.body}
                primary={{ label: t.web_cta.quote_label, href: quoteHref(page.slug) }}
                primaryIcon={t.web_cta.quote_icon}
                quoteLabel=""
                quoteHref={quoteHref(page.slug)}
              >
                {t.hero.whatsapp_button ? (
                  <WhatsAppCta href={whatsapp} label={t.hero.whatsapp_button} />
                ) : null}
              </HubCtaBand>
            ) : null
          ) : t.cta.visible ? (
            <HubCtaBand
              heading={t.cta.heading}
              body={t.cta.body}
              primary={t.cta.primary}
              primaryIcon={t.cta.primary_icon}
              quoteLabel={t.cta.secondary_label}
              quoteIcon={t.cta.secondary_icon}
              quoteHref={quoteHref(page.slug)}
            />
          ) : null,
        }}
      />
    </>
  );
}
