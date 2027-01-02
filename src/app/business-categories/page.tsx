import type { Metadata } from 'next';
// Up to ~165 links to per-request pages: prefetch on intent only.
import { HoverPrefetchLink as Link } from '@/components/hover-prefetch-link';
import { findSection, getCategories, getPageSections, type Category } from '@/lib/queries';
import { PageParts, SiteHero, openSitePage } from '@/components/site-page';
import { seoMetadata } from '@/lib/seo';
import { getPageContent } from '@/lib/content/get';
import { InlineMarkdown } from '@/components/markdown';

export const revalidate = 3600;
const TITLE = 'Business Categories | Find Companies by Industry';
const DESCRIPTION =
  'Browse businesses by industry and category. Discover companies, services, and local providers in the directory.';

export async function generateMetadata(): Promise<Metadata> {
  return seoMetadata('/business-categories', {
    title: TITLE,
    description: DESCRIPTION,
    openGraph: { title: TITLE, description: DESCRIPTION },
    twitter: { card: 'summary_large_image', title: TITLE },
  });
}

export default async function CategoriesPage() {
  await openSitePage('/business-categories');
  const [sections, categories, { hero }] = await Promise.all([
    getPageSections('categories'),
    getCategories(),
    getPageContent('business_categories'),
  ]);
  // A header kept in Admin → Pages (the older page sections) is shown until the hero
  // is saved in Admin → Content; from then on the Content copy wins.
  const header = hero.edited ? undefined : findSection(sections, 'header');

  // Top-level categories as cards, each listing its subcategories, so a tree of
  // 18 parents and ~150 children reads as 18 groups rather than one long grid.
  const ids = new Set(categories.map((c) => c.id));
  const childrenOf = new Map<string, Category[]>();
  for (const c of categories) {
    if (!c.parent_id || !ids.has(c.parent_id)) continue;
    childrenOf.set(c.parent_id, [...(childrenOf.get(c.parent_id) ?? []), c]);
  }
  const roots = categories.filter((c) => !c.parent_id || !ids.has(c.parent_id));

  const trail = [{ label: 'Home', href: '/' }, { label: header?.heading ?? hero.crumb }];

  const intro = hero.intro ? (
    <InlineMarkdown text={hero.intro} linkClassName="text-hero-green-light hover:underline" />
  ) : undefined;

  return (
    <PageParts
      route="/business-categories"
      hero={
        <SiteHero
          route="/business-categories"
          trail={trail}
          eyebrow={hero.eyebrow}
          heading={
            header?.heading ?? (
              <>
                {hero.heading}
                {hero.highlight ? (
                  <>
                    {' '}
                    <span className="text-hero-green-light">{hero.highlight}</span>
                  </>
                ) : null}
              </>
            )
          }
          subheading={header?.subheading ?? intro}
          stats={[
            { value: roots.length, label: hero.stat_categories },
            { value: categories.length - roots.length, label: hero.stat_subcategories },
          ]}
        >
          {header?.subheading && intro ? (
            <p className="max-w-[580px] text-base leading-[1.75] text-white/60">{intro}</p>
          ) : null}
        </SiteHero>
      }
      parts={{
        categories: (
          <div className="container-page py-10 md:py-12">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {roots.map((c) => {
                const kids = childrenOf.get(c.id) ?? [];
                return (
                  <section key={c.id} className="surface-card p-5">
                    <h2 className="font-title-md text-title-md">
                      <Link href={`/category/${c.slug}`} className="hover:text-brand-700">
                        {c.name}
                      </Link>
                    </h2>
                    {c.description ? (
                      <p className="mt-1 text-sm text-[var(--text-muted)]">
                        <InlineMarkdown text={c.description} />
                      </p>
                    ) : null}
                    {kids.length ? (
                      <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-sm">
                        {kids.map((k) => (
                          <li key={k.id}>
                            <Link
                              href={`/category/${k.slug}`}
                              className="hover:text-brand-700 text-[var(--text-muted)] hover:underline"
                            >
                              {k.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </section>
                );
              })}
            </div>
          </div>
        ),
      }}
    />
  );
}
