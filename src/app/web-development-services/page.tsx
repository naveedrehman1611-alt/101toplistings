import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ServicePageView } from '@/components/service-page';
import { hiddenParts, openSitePage } from '@/components/site-page';
import { Icon } from '@/components/icon';
import { HubSectionHeader } from '@/components/services-hub/hub-section-header';
import { ServiceCard } from '@/components/services-hub/service-card';
import { InlineMarkdown } from '@/components/markdown';
import { getPageContent } from '@/lib/content/get';
import { serviceKey } from '@/lib/content/pages/services';
import { WEB_DEVELOPMENT_BASE, servicePage } from '@/lib/service-pages';
import { seoMetadata } from '@/lib/seo';
import { shownServices } from '@/lib/shown-pages';

export const revalidate = 3600;

const PAGE = servicePage('web-development');

export async function generateMetadata(): Promise<Metadata> {
  if (!PAGE) return {};
  return seoMetadata('/web-development-services', {
    title: PAGE.title,
    description: PAGE.description,
    openGraph: { title: PAGE.title, description: PAGE.description },
    twitter: { card: 'summary_large_image', title: PAGE.title },
  });
}

/**
 * The web development landing page plus blocks listing the pages under it and
 * the technologies we build with. Those blocks' copy is the "Web development"
 * page in Admin → Content; the rest is its section under "Service pages".
 */
export default async function WebDevelopmentPage() {
  if (!PAGE) notFound();
  await openSitePage(PAGE.path);
  const [content, services, template, subServices, hidden] = await Promise.all([
    getPageContent('web_development'),
    getPageContent('service'),
    getPageContent('service_template'),
    shownServices((p) => p.path.startsWith(`${WEB_DEVELOPMENT_BASE}/`)),
    hiddenParts(PAGE.path),
  ]);
  const { sub_services: c, technologies: tech } = content;
  const shown = c.visible && !hidden.has('sub_services');
  const showTech = tech.visible && tech.items.length > 0;
  return (
    <ServicePageView
      page={PAGE}
      // Related services repeat sub-service cards; only a hidden block leaves them in.
      extraSlugs={shown ? subServices.map((s) => s.slug) : []}
      extra={{
        sub_services: c.visible ? (
          <section aria-labelledby="sp-sub-services">
            <HubSectionHeader
              id="sp-sub-services"
              icon={c.icon}
              title={c.heading}
              count={`${subServices.length} ${c.count}`}
            />
            {c.intro ? (
              <p className="-mt-2 mb-6 max-w-3xl text-[var(--text-muted)]">
                <InlineMarkdown text={c.intro} />
              </p>
            ) : null}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {subServices.map((s) => (
                <ServiceCard
                  key={s.slug}
                  service={s}
                  tag={services[serviceKey(s.slug)]?.tag ?? s.tag}
                  learnMore={template.related.learn_more}
                />
              ))}
            </div>
          </section>
        ) : null,
        technologies: showTech ? (
          <section aria-labelledby="sp-tech">
            <HubSectionHeader
              id="sp-tech"
              icon={tech.icon}
              title={tech.heading}
              count={`${tech.items.length} ${tech.count}`}
            />
            {tech.intro ? (
              <p className="-mt-2 mb-6 max-w-3xl text-[var(--text-muted)]">
                <InlineMarkdown text={tech.intro} />
              </p>
            ) : null}
            <ul className="flex flex-wrap gap-3">
              {tech.items.map((item, i) => (
                <li
                  key={`${i}-${item.name}`}
                  className="border-border-subtle text-on-surface inline-flex items-center gap-1.5 rounded-full border-[1.5px] bg-white px-4 py-2 text-[13px] font-bold"
                >
                  <Icon name="check_circle" size={16} className="text-primary-container" />
                  {item.name}
                </li>
              ))}
            </ul>
          </section>
        ) : null,
      }}
    />
  );
}
