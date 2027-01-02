import type { Metadata } from 'next';
import { Button } from '@/components/ui';
import { Icon } from '@/components/icon';
import { PageParts, SiteHero, openSitePage } from '@/components/site-page';
import { seoMetadata } from '@/lib/seo';
import { getPageContent } from '@/lib/content/get';
import type { SectionValues } from '@/lib/content/schema';
import type { ADD_BUSINESS_PAGE } from '@/lib/content/pages/company';
import { HighlightedHeading } from '@/components/company/highlighted';
import { InlineMarkdown } from '@/components/markdown';

export const revalidate = 3600;

const TITLE = 'Add Your Business Free – Free Business Listing';
const DESCRIPTION =
  'Create a free business listing and help customers discover your company, services, location, and website. Every listing is reviewed before it goes live.';

export async function generateMetadata(): Promise<Metadata> {
  return seoMetadata('/add-business', {
    title: TITLE,
    description: DESCRIPTION,
    openGraph: { title: TITLE, description: DESCRIPTION },
    twitter: { card: 'summary_large_image', title: TITLE },
  });
}

type Sections = (typeof ADD_BUSINESS_PAGE)['sections'];
type Content = { [K in keyof Sections]: SectionValues<Sections[K]> };

export default async function AddBusinessPage() {
  await openSitePage('/add-business');
  const { hero, why, good_listing, review } = await getPageContent('add_business');
  const trail = [{ label: 'Home', href: '/' }, { label: 'Add your business' }];

  return (
    <PageParts
      route="/add-business"
      hero={
        <SiteHero
          route="/add-business"
          trail={trail}
          eyebrow={hero.eyebrow}
          heading={<HighlightedHeading c={hero} className="text-hero-green-light" />}
          subheading={hero.intro}
        >
          {(hero.primary.label && hero.primary.href) ||
          (hero.secondary.label && hero.secondary.href) ? (
            <div className="flex flex-wrap gap-3">
              {hero.primary.label && hero.primary.href ? (
                <Button href={hero.primary.href}>
                  <Icon name={hero.primary_icon} size={20} />
                  {hero.primary.label}
                </Button>
              ) : null}
              {hero.secondary.label && hero.secondary.href ? (
                <Button href={hero.secondary.href} variant="ghost">
                  {hero.secondary.label}
                </Button>
              ) : null}
            </div>
          ) : null}
        </SiteHero>
      }
      bands={[
        {
          parts: ['why', 'good_listing', 'review'],
          className: 'container-page space-y-16 py-10 md:py-12',
        },
      ]}
      parts={{
        why: why.visible ? <WhySection c={why} /> : null,
        good_listing: good_listing.visible ? <GoodListingSection c={good_listing} /> : null,
        review: review.visible ? <ReviewSection c={review} /> : null,
      }}
    />
  );
}

function WhySection({ c }: { c: Content['why'] }) {
  return (
    <>
      <h2 className="font-headline-md text-headline-md">{c.heading}</h2>
      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
        {c.items.map((w, i) => (
          <div key={i} className="surface-card flex flex-col p-6">
            <div className="bg-surface-container-low text-primary-container mb-4 flex h-12 w-12 items-center justify-center rounded-xl">
              <Icon name={w.icon} size={26} />
            </div>
            <h3 className="font-title-md text-title-md">{w.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
              <InlineMarkdown text={w.body} />
            </p>
          </div>
        ))}
      </div>
    </>
  );
}

function GoodListingSection({ c }: { c: Content['good_listing'] }) {
  return (
    <>
      <h2 className="font-headline-md text-headline-md">{c.heading}</h2>
      {c.intro ? (
        <p className="mt-3 max-w-3xl text-[var(--text-muted)]">
          <InlineMarkdown text={c.intro} />
        </p>
      ) : null}
      <ul className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2">
        {c.items.map((item, i) => (
          <li key={i} className="surface-card flex items-start gap-3 p-4 text-sm">
            <Icon
              name="check_circle"
              size={20}
              className="text-primary-container mt-0.5 shrink-0"
            />
            <span>{item.text}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function ReviewSection({ c }: { c: Content['review'] }) {
  return (
    <>
      <h2 className="font-headline-md text-headline-md">{c.heading}</h2>
      <p className="mt-3 max-w-3xl leading-relaxed text-[var(--text-muted)]">
        <InlineMarkdown text={c.body} />
      </p>
    </>
  );
}
