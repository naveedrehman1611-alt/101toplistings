import type { Metadata } from 'next';
import { findSection, getPageSections } from '@/lib/queries';
import { getPageContent } from '@/lib/content/get';
import { serviceKey } from '@/lib/content/pages/services';
import { JsonLd } from '@/components/json-ld';
import { DEFAULT_AREA_SERVED } from '@/lib/service-pages';
import { shownServices } from '@/lib/shown-pages';
import { SITE_URL } from '@/lib/supabase';
import { seoMetadata } from '@/lib/seo';
import { HUB_CATEGORIES, UNFEATURED_HUBS, hubIcon, hubTitle } from '@/lib/services-hub';
import { InlineMarkdown } from '@/components/markdown';
import { PageParts, SiteHero, openSitePage } from '@/components/site-page';
import { HubSectionHeader } from '@/components/services-hub/hub-section-header';
import { ServiceCard } from '@/components/services-hub/service-card';
import { IndustryTile } from '@/components/services-hub/industry-tile';
import { HubCtaBand } from '@/components/services-hub/hub-cta-band';
import { ProjectsSection } from '@/components/projects/project-card';
import { chunk } from '@/lib/chunk';
import { getProjects } from '@/lib/projects';

export const revalidate = 3600;

const TITLE = 'SEO Services – Technical, Local & On-Page SEO';
const DESCRIPTION =
  'Improve rankings, organic traffic, authority, and leads with technical SEO, on-page SEO, local SEO, link building, and content.';

export async function generateMetadata(): Promise<Metadata> {
  return seoMetadata('/seo-services', {
    title: TITLE,
    description: DESCRIPTION,
    openGraph: { title: TITLE, description: DESCRIPTION },
    twitter: { card: 'summary_large_image', title: TITLE },
  });
}

export default async function ServicesPage() {
  await openSitePage('/seo-services');
  const [sections, content, services, template, projects, projectWords, all] = await Promise.all([
    getPageSections('services'),
    getPageContent('seo_services'),
    getPageContent('service'),
    getPageContent('service_template'),
    getProjects(),
    getPageContent('projects'),
    shownServices(),
  ]);
  const { hero, groups: g, industries: ind, cta } = content;
  // A header kept in Admin → Pages (the older page sections) is shown until the hero
  // is saved in Admin → Content; from then on the Content copy wins.
  const header = hero.edited ? undefined : findSection(sections, 'header');
  const heading = header?.heading ?? (
    <>
      {hero.heading_start ? `${hero.heading_start} ` : null}
      {hero.heading_highlight ? (
        <span className="text-hero-green-light">{hero.heading_highlight}</span>
      ) : null}
      {hero.heading_end ? ` ${hero.heading_end}` : null}
    </>
  );
  const subheading = header?.subheading ?? hero.intro;
  const tagOf = (slug: string, fallback: string) => services[serviceKey(slug)]?.tag ?? fallback;

  // Sections in HUB_CATEGORIES order; one with no services yet is skipped.
  const groups = HUB_CATEGORIES.map((c) => ({
    ...c,
    title: hubTitle(content, c.id),
    icon: hubIcon(content, c.id),
    services: all.filter((s) => s.hub === c.id),
  })).filter((c) => c.services.length > 0);
  const categories = groups.filter((c) => c.id !== 'industry');
  const industries = groups.find((c) => c.id === 'industry');
  const industryCount = industries?.services.length ?? 0;
  // The "SEO Services" figure leaves out the web development pages shown on the hub too.
  const webCount = groups.find((c) => c.id === 'web')?.services.length ?? 0;
  const serviceCount = all.length - industryCount - webCount;

  const trail = [{ label: 'Home', href: '/' }, { label: 'SEO services' }];
  // Built from the same list so the structured data always matches the cards.
  const offerCatalog = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'SEO services',
      itemListElement: all.map((s) => ({
        '@type': 'Offer',
        itemOffered: {
          '@type': 'Service',
          name: s.name,
          serviceType: s.name,
          description: s.description,
          url: `${SITE_URL}${s.path}`,
          areaServed: s.areaServed ?? DEFAULT_AREA_SERVED,
        },
      })),
    },
  };

  return (
    <>
      <JsonLd data={offerCatalog} />
      <PageParts
        route="/seo-services"
        hero={
          <SiteHero
            route="/seo-services"
            trail={trail}
            eyebrow={hero.eyebrow}
            heading={heading}
            subheading={subheading}
            stats={[
              { value: serviceCount, label: hero.stat_services },
              {
                value: (
                  <>
                    {industryCount}
                    <sup className="text-base">+</sup>
                  </>
                ),
                label: hero.stat_industries,
              },
              { value: hero.stat_audit_value, label: hero.stat_audit_label },
            ]}
          />
        }
        bands={[
          {
            parts: ['groups', 'industries'],
            className: 'bg-white py-20 lg:py-[100px]',
            inside: 'container-page space-y-16',
          },
        ]}
        parts={{
          groups: g.visible ? (
            <>
              {g.heading || g.intro ? (
                <section
                  aria-labelledby={g.heading ? 'seo-services-intro' : undefined}
                  className="mb-10 max-w-3xl"
                >
                  {g.heading ? (
                    <h2
                      id="seo-services-intro"
                      className="font-display text-on-surface text-[22px] leading-tight font-extrabold"
                    >
                      {g.heading}
                    </h2>
                  ) : null}
                  {g.intro ? (
                    <p className="text-on-surface mt-3 text-base leading-7">
                      <InlineMarkdown text={g.intro} />
                    </p>
                  ) : null}
                </section>
              ) : null}
              <div className="space-y-16">
                {categories.map(({ id, title, icon, services: list }) => (
                  <section key={id} aria-labelledby={`hub-${id}`}>
                    <HubSectionHeader
                      id={`hub-${id}`}
                      icon={icon}
                      title={title}
                      count={`${list.length} ${list.length === 1 ? g.count_one : g.count_many}`}
                    />
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {list.map((s, i) => (
                        <ServiceCard
                          key={s.slug}
                          service={s}
                          tag={tagOf(s.slug, s.tag)}
                          featured={i === 0 && !UNFEATURED_HUBS.includes(id)}
                          learnMore={g.learn_more}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </>
          ) : null,
          industries:
            ind.visible && industries ? (
              <section aria-labelledby="hub-industry">
                <HubSectionHeader
                  id="hub-industry"
                  icon={industries.icon}
                  title={industries.title}
                  count={`${industryCount} ${ind.count}`}
                />
                {/* One <ul> per 48 tiles: 64+ in one list is past the 60 children an
                    audit flags, and 48 fills whole rows at 2, 3 and 4 columns. */}
                {chunk(industries.services, 48).map((run, i) => (
                  <ul
                    key={i}
                    className={`${i > 0 ? 'mt-3' : ''} grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4`}
                  >
                    {run.map((s) => (
                      <li key={s.slug}>
                        <IndustryTile name={s.name} icon={s.icon} href={s.path} />
                      </li>
                    ))}
                  </ul>
                ))}
              </section>
            ) : null,
          projects: template.projects.visible ? (
            <ProjectsSection
              id="hub-projects"
              heading={template.projects.heading_seo}
              projects={projects.filter((p) => p.on_seo)}
              labels={projectWords.labels}
              place="seo"
              more={template.projects.more}
            />
          ) : null,
          cta: cta.visible ? (
            <HubCtaBand
              heading={cta.heading}
              body={cta.body}
              primary={cta.primary}
              primaryIcon={cta.primary_icon}
              quoteLabel={cta.secondary.label}
              quoteIcon={cta.secondary_icon}
              quoteHref={cta.secondary.href}
            />
          ) : null,
        }}
      />
    </>
  );
}
