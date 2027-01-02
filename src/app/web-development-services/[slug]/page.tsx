import type { Metadata } from 'next';
import { permanentRedirect } from 'next/navigation';
import { customMetadata, customPageAt } from '@/components/custom-page-route';
import { ServicePageView } from '@/components/service-page';
import { openSitePage } from '@/components/site-page';
import { redirectOrNotFound } from '@/lib/redirects';
import { SERVICE_PAGES, WEB_DEVELOPMENT_BASE, servicePage } from '@/lib/service-pages';
import { seoMetadata, type SeoRoute } from '@/lib/seo';

export const revalidate = 3600;
// Every web development page is prerendered below. Other slugs reach the page
// too: one made in Admin → Pages inside Web Development, or a slug typed with
// capitals, which 308s to its lowercase page. Anything else follows a stored
// redirect or is a 404.
export const dynamicParams = true;

type Props = { params: Promise<{ slug: string }> };

/** Pages under the landing page; the landing page itself is /web-development-services. */
const isWebSubPage = (path: string) => path.startsWith(`${WEB_DEVELOPMENT_BASE}/`);

export function generateStaticParams() {
  return SERVICE_PAGES.filter((p) => isWebSubPage(p.path)).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = servicePage(slug);
  if (!page || !isWebSubPage(page.path)) {
    return (await customMetadata(`${WEB_DEVELOPMENT_BASE}/${slug}`)) ?? {};
  }
  return seoMetadata(page.path as SeoRoute, {
    title: page.title,
    description: page.description,
    openGraph: { title: page.title, description: page.description },
    twitter: { card: 'summary_large_image', title: page.title },
  });
}

export default async function WebDevelopmentServicePage({ params }: Props) {
  const { slug } = await params;
  const page = servicePage(slug);
  if (!page || !isWebSubPage(page.path)) {
    const lower = servicePage(slug.toLowerCase());
    if (lower && isWebSubPage(lower.path)) permanentRedirect(lower.path);
    const made = await customPageAt(`${WEB_DEVELOPMENT_BASE}/${slug}`);
    return made ?? redirectOrNotFound(`${WEB_DEVELOPMENT_BASE}/${encodeURIComponent(slug)}`);
  }
  await openSitePage(page.path);
  return <ServicePageView page={page} />;
}
