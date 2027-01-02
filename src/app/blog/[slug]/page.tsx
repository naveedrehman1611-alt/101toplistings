import type { Metadata } from 'next';
import Image from 'next/image';
import {
  getBlogPost,
  getBlogPosts,
  getChosenRelated,
  getPostCards,
  getSettings,
  settingText,
  type BlogPostDetail,
} from '@/lib/queries';
import { PageHero } from '@/components/page-hero';
import { SITE_URL } from '@/lib/supabase';
import { SHARE_IMAGE, absoluteUrl, pageMetadata, withoutBrandSuffix } from '@/lib/seo';
import { FOUNDER_ID } from '@/lib/founder';
import { redirectOrNotFound, redirectToLowercase } from '@/lib/redirects';
import { jsonLdHtml } from '@/lib/json-ld';
import { JsonLd, breadcrumbSchema } from '@/components/json-ld';
import { movedBlocks } from '@/lib/moves';
import { getMoves } from '@/lib/site-settings';
import { getPageContent } from '@/lib/content/get';
import { fill } from '@/components/browse/fill';
import {
  listingIds,
  markdownToBlocks,
  parseContent,
  tableOfContents,
  type Doc,
} from '@/lib/blog-content';
import { BLOG_CLUSTERS, getClusterPostCounts } from '@/lib/blog-clusters';
import { clusterSection } from '@/components/blog-cluster-page';
import { articleListings, postAuthor } from '@/lib/blog-extras';
import { mediaUrl } from '@/lib/media';
import { AuthorBox, AuthorName, AuthorPhoto } from '@/components/blog/author-box';
import { PostBody } from '@/components/blog/post-body';
import { PostCard, postDate } from '@/components/blog/post-card';
import { PostCta } from '@/components/blog/post-cta';
import { PostSidebar } from '@/components/blog/post-sidebar';
import { ShareButtons } from '@/components/blog/share-buttons';
import { TableOfContents } from '@/components/blog/table-of-contents';

export const revalidate = 3600;

export async function generateStaticParams() {
  const posts = await getBlogPosts();
  return posts.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getBlogPost(slug);
  if (!post) return { title: 'Not found' };
  const [settings, author] = await Promise.all([getSettings(), postAuthor(post.author)]);
  const brand = settingText(settings, 'brand.name', 'RankYouSite');
  const title = withoutBrandSuffix(post.seo_title ?? post.title, brand);
  const description = post.seo_description ?? post.standfirst ?? '';
  return pageMetadata(`/blog/${post.slug}`, {
    title,
    description,
    // Self-canonical unless the editor set an override (validated as http(s) on save).
    alternates: post.canonical_url ? { canonical: post.canonical_url } : undefined,
    openGraph: {
      title,
      description,
      type: 'article',
      ...(post.published_at ? { publishedTime: post.published_at } : {}),
      ...(post.updated_at ? { modifiedTime: post.updated_at } : {}),
      ...(author?.href ? { authors: [absoluteUrl(author.href)] } : {}),
      images: [shareImage(post)],
    },
  });
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getBlogPost(slug);
  // A retired slug may have a stored redirect; otherwise this renders the 404.
  if (!post) {
    await redirectToLowercase('/blog', slug, getBlogPost);
    return redirectOrNotFound(`/blog/${encodeURIComponent(slug)}`);
  }

  const doc = movedBlocks(article(post), await getMoves());
  const [cards, chosen, content, blog, clusters, counts, author, listings] = await Promise.all([
    getPostCards({ limit: 50 }),
    getChosenRelated(post.id).then((ids) => (ids.length ? getPostCards({ limit: 6, ids }) : [])),
    getPageContent('blog_post'),
    getPageContent('blog'),
    getPageContent('blog_clusters'),
    getClusterPostCounts(),
    postAuthor(post.author),
    articleListings(listingIds(doc)),
  ]);
  const { hero, sidebar, audit, share, blocks, related: relatedCopy, cta } = content;

  const others = cards.filter((p) => p.id !== post.id);
  // Those the editor chose, then the same category, then the newest. A chosen
  // post that is no longer published is not among them, so another takes its place.
  const picked = new Map(
    [
      ...chosen,
      ...others.filter((p) => post.category_id && p.category_id === post.category_id),
      ...others,
    ].map((p) => [p.id, p]),
  );
  picked.delete(post.id);
  const related = [...picked.values()].slice(0, 3);

  // Only a later edit counts as an update, not the save that published the post.
  const updated =
    post.updated_at &&
    post.published_at &&
    postDate(post.updated_at) !== postDate(post.published_at)
      ? post.updated_at
      : null;
  const toc = tableOfContents(doc);
  const cluster = BLOG_CLUSTERS.find((c) => c.slug === post.category?.slug);

  const url = `${SITE_URL}/blog/${post.slug}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.standfirst ?? undefined,
    datePublished: post.published_at ?? undefined,
    dateModified: post.updated_at ?? post.published_at ?? undefined,
    url,
    mainEntityOfPage: url,
    image: absoluteUrl(post.cover ? mediaUrl(post.cover.path) : shareImage(post).url),
    articleSection: post.category?.name,
    author: author
      ? {
          '@type': 'Person',
          ...(author.founder ? { '@id': FOUNDER_ID } : {}),
          name: author.name,
          ...(author.role ? { jobTitle: author.role } : {}),
          ...(author.photo ? { image: absoluteUrl(author.photo) } : {}),
          ...(author.href ? { url: absoluteUrl(author.href) } : {}),
        }
      : { '@id': `${SITE_URL}/#organization` },
    publisher: { '@id': `${SITE_URL}/#organization` },
  };

  const trail = [
    { label: 'Home', href: '/' },
    { label: hero.blog_crumb, href: '/blog' },
    { label: post.title },
  ];
  const side = (
    <PostSidebar
      latest={others.slice(0, 3)}
      categories={BLOG_CLUSTERS.map((c) => ({
        name: clusterSection(clusters, c.slug).name,
        path: c.path,
        count: counts.get(c.slug) ?? 0,
      }))}
      headings={sidebar}
      audit={audit}
    />
  );

  return (
    <>
      <JsonLd data={breadcrumbSchema(trail, `/blog/${post.slug}`)} />
      {/* The title is editor-written: escape "<" so a "</script>" in it cannot close the tag. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(jsonLd)} />
      <PageHero
        trail={trail}
        eyebrow={hero.eyebrow}
        badge={post.category ? { label: post.category.name, href: cluster?.path } : undefined}
        heading={post.title}
        subheading={post.standfirst || undefined}
      >
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-3 text-sm text-white/70">
            {author ? <AuthorPhoto author={author} size={44} /> : null}
            <p className="flex flex-wrap gap-x-2">
              {author ? (
                <span>
                  By <AuthorName author={author} className="font-semibold text-white" />
                </span>
              ) : null}
              {post.published_at ? (
                <span>
                  {author ? '· ' : ''}Published{' '}
                  <time dateTime={post.published_at}>{postDate(post.published_at)}</time>
                </span>
              ) : null}
              {updated ? (
                <span>
                  · Updated <time dateTime={updated}>{postDate(updated)}</time>
                </span>
              ) : null}
              {post.read_minutes ? (
                <span>· {fill(hero.read_time, { minutes: post.read_minutes })}</span>
              ) : null}
            </p>
          </div>
          <ShareButtons url={url} title={post.title} labels={share} dark />
        </div>
      </PageHero>
      <div className="container-page py-10 md:py-12">
        {post.cover ? (
          <Image
            src={mediaUrl(post.cover.path)}
            alt={post.cover.alt ?? ''}
            width={post.cover.width ?? 1200}
            height={post.cover.height ?? 675}
            preload
            sizes="(min-width: 1280px) 1184px, 100vw"
            className="mb-10 max-h-[520px] w-full rounded-2xl object-cover"
          />
        ) : null}
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            {toc.length ? (
              <div className="mb-8 lg:hidden">
                <TableOfContents entries={toc} heading={sidebar.contents} variant="box" />
              </div>
            ) : null}
            <article>
              <PostBody
                doc={doc}
                extras={{ author, listings, labels: { ...blocks, written_by: share.written_by } }}
              />
            </article>
            <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border)] pt-6">
              <p className="font-semibold text-[var(--text)]">{share.heading}</p>
              <ShareButtons url={url} title={post.title} labels={share} />
            </div>
            {author ? <AuthorBox author={author} label={share.written_by} /> : null}
          </div>
          <div className="min-w-0 space-y-6">
            {toc.length ? (
              // Alone in its column on a computer, so it can follow the reader down.
              <div className="bg-surface-bg hidden lg:sticky lg:top-20 lg:z-10 lg:-mt-8 lg:block lg:pt-8 lg:pb-2">
                <TableOfContents entries={toc} heading={sidebar.contents} variant="side" />
              </div>
            ) : null}
            {side}
          </div>
        </div>

        {related.length > 0 && relatedCopy.visible ? (
          <section className="mt-14">
            <h2 className="font-headline-md text-headline-md text-[var(--text)]">
              {relatedCopy.heading}
            </h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((p) => (
                <PostCard key={p.id} post={p} labels={blog.posts} as="h3" />
              ))}
            </div>
          </section>
        ) : null}
        {cta.visible ? <PostCta content={cta} /> : null}
      </div>
    </>
  );
}

/** The article's blocks; a post from before the new editor is read from its old text. */
function article(post: BlogPostDetail): Doc {
  if (post.content) {
    try {
      return parseContent(post.content);
    } catch (e) {
      console.error(`[blog] content of "${post.slug}" could not be read:`, e);
    }
  }
  return markdownToBlocks(post.body ?? '');
}

/** What a shared link shows: the post's own share image, else its cover, else the site's. */
function shareImage(post: BlogPostDetail) {
  const m = post.og_image ?? post.cover;
  if (!m) return SHARE_IMAGE;
  return {
    url: mediaUrl(m.path),
    ...(m.width && m.height ? { width: m.width, height: m.height } : {}),
    alt: m.alt || post.title,
  };
}
