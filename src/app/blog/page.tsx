import type { Metadata } from 'next';
import Link from 'next/link';
import { findSection, getBlogPosts, getPageSections, getPostCards } from '@/lib/queries';
import { EmptyState } from '@/components/ui';
import { PageParts, SiteHero, openSitePage } from '@/components/site-page';
import { seoMetadata } from '@/lib/seo';
import { BLOG_CLUSTERS } from '@/lib/blog-clusters';
import { getPageContent } from '@/lib/content/get';
import { clusterSection } from '@/components/blog-cluster-page';
import { PostCard } from '@/components/blog/post-card';

const TITLE = 'Business, SEO & Digital Marketing Blog';
const DESCRIPTION =
  'A business directory, SEO and digital marketing blog: practical guides on listings, local visibility, rankings and growing your business online.';

export const revalidate = 3600;
export async function generateMetadata(): Promise<Metadata> {
  const posts = await getBlogPosts();
  return seoMetadata('/blog', {
    title: TITLE,
    description: DESCRIPTION,
    openGraph: { title: TITLE, description: DESCRIPTION },
    twitter: { card: 'summary_large_image', title: TITLE },
    // Noindex (but followed) until the first post is published, like the guide hubs.
    ...(posts.length === 0 ? { robots: { index: false, follow: true } } : {}),
  });
}

export default async function BlogIndex() {
  await openSitePage('/blog');
  const [sections, posts, { hero, posts: list }, clusters] = await Promise.all([
    getPageSections('blog'),
    getPostCards({ limit: 50 }),
    getPageContent('blog'),
    getPageContent('blog_clusters'),
  ]);
  // A header kept in Admin → Pages (the older page sections) is shown until the hero
  // is saved in Admin → Content; from then on the Content copy wins.
  const header = hero.edited ? undefined : findSection(sections, 'header');
  const heading = header?.heading ?? hero.heading;
  // Newest first, so this is the newest featured one; any other is a plain card.
  const featured = posts.find((p) => p.is_featured);
  const rest = posts.filter((p) => p !== featured);
  return (
    <PageParts
      route="/blog"
      hero={
        <SiteHero
          route="/blog"
          schema={false}
          trail={[{ label: 'Home', href: '/' }, { label: heading }]}
          eyebrow={hero.eyebrow}
          heading={heading}
          subheading={(header ? header.subheading : hero.intro) || undefined}
          stats={[
            {
              value: posts.length,
              label: posts.length === 1 ? hero.stat_article : hero.stat_articles,
            },
            { value: BLOG_CLUSTERS.length, label: hero.stat_hubs },
          ]}
        >
          <nav aria-label="Guides" className="flex flex-wrap gap-2">
            {BLOG_CLUSTERS.map((c) => (
              <Link
                key={c.slug}
                href={c.path}
                className="rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-sm font-semibold text-white/80 transition-colors hover:border-white/30 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {clusterSection(clusters, c.slug).name}
              </Link>
            ))}
          </nav>
        </SiteHero>
      }
      parts={{
        posts: (
          <div className="container-page py-10 md:py-12">
            {posts.length === 0 ? (
              <EmptyState title={list.empty_title} body={list.empty_body} />
            ) : (
              <div className="space-y-8">
                {featured ? (
                  <PostCard post={featured} labels={list} badge={list.featured} featured />
                ) : null}
                {rest.length ? (
                  <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {rest.map((p) => (
                      <PostCard key={p.id} post={p} labels={list} />
                    ))}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        ),
      }}
    />
  );
}
