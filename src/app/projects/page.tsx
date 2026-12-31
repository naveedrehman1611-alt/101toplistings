import type { Metadata } from 'next';
import { PageParts, SiteHero, openSitePage } from '@/components/site-page';
import { ProjectCard } from '@/components/projects/project-card';
import { ProjectCta } from '@/components/projects/project-cta';
import { getPageContent } from '@/lib/content/get';
import { getProjects } from '@/lib/projects';
import { seoMetadata } from '@/lib/seo';

export const revalidate = 3600;

const TITLE = 'Our Projects: Websites & SEO Work';
const DESCRIPTION =
  'Websites we built and SEO work we completed for real clients: what each client needed, what we did, and a link to the live website.';

export async function generateMetadata(): Promise<Metadata> {
  // A page with no projects has nothing to index (and so no canonical).
  const empty = (await getProjects()).length === 0;
  return seoMetadata('/projects', {
    title: TITLE,
    description: DESCRIPTION,
    ...(empty ? { robots: { index: false, follow: true } } : {}),
  });
}

export default async function ProjectsPage() {
  await openSitePage('/projects');
  const [projects, c] = await Promise.all([getProjects(), getPageContent('projects')]);
  const trail = [{ label: 'Home', href: '/' }, { label: 'Projects' }];
  return (
    <PageParts
      route="/projects"
      hero={
        <SiteHero
          route="/projects"
          trail={trail}
          eyebrow={c.hero.eyebrow}
          heading={c.hero.heading}
          subheading={c.hero.intro}
        />
      }
      parts={{
        list: (
          <section aria-label={c.hero.heading} className="bg-hero-strip py-16 lg:py-20">
            <div className="container-page">
              {projects.length ? (
                <ul className="grid gap-6">
                  {projects.map((p) => (
                    <ProjectCard key={p.slug} project={p} labels={c.labels} />
                  ))}
                </ul>
              ) : (
                <p className="text-base text-[var(--text-muted)]">{c.hero.empty}</p>
              )}
            </div>
          </section>
        ),
        cta: c.cta.visible ? <ProjectCta c={c.cta} /> : null,
      }}
    />
  );
}
