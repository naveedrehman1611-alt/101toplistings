import type { Metadata } from 'next';
import { getCategories, getCities, getSettings, settingText } from '@/lib/queries';
import { getCountryNames } from '@/lib/locations';
import { getCountryCounts, getDirectoryStats } from '@/lib/directory-stats';
import { getHomeListings } from '@/lib/home-listings';
import { getSiteRating, getTrustpilotUrl } from '@/lib/site-reviews';
import { getTestimonials } from '@/lib/testimonials';
import { seoMetadata } from '@/lib/seo';
import { getPageContent } from '@/lib/content/get';
import { Hero } from '@/components/home/hero';
import { HeroStats } from '@/components/home/hero-stats';
import { TopRated } from '@/components/home/top-rated';
import { Countries } from '@/components/home/countries';
import { Story } from '@/components/home/story';
import { WhyChoose } from '@/components/home/why-choose';
import { Cities, pickHomeCities } from '@/components/home/cities';
import { Services } from '@/components/home/services';
import { HowItWorks } from '@/components/home/how-it-works';
import { GrowVisibility } from '@/components/home/grow-visibility';
import { HelpingCustomers } from '@/components/home/helping-customers';
import { CtaBanner } from '@/components/home/cta-banner';
import { ClientTestimonials } from '@/components/home/client-testimonials';
import { Faq } from '@/components/home/faq';
import { FinalCta } from '@/components/home/final-cta';
import { PageParts, openSitePage } from '@/components/site-page';

export const revalidate = 3600; // ISR — §1.5 rendering table

// Strategy title and description; an override held by the SEO manager for "/" still wins.
export async function generateMetadata(): Promise<Metadata> {
  const brand = settingText(await getSettings(), 'brand.name', 'RankYouSite');
  const title = `Free Business Listing Site & Directory + SEO Services | ${brand}`;
  const description = `Add your free business listing on ${brand}, a free business directory for Pakistan, UK, USA, UAE & Europe. Get found online and grow with SEO services.`;
  return seoMetadata('/', {
    title: { absolute: title },
    description,
    openGraph: { title, description },
    twitter: { card: 'summary_large_image', title, description },
  });
}

/**
 * The Stitch home page. Copy, links and images come from Admin → Content
 * (src/lib/content/pages/home.ts holds the defaults); every figure, card and
 * city count comes from Supabase and is hidden when it is missing.
 */
export default async function HomePage() {
  await openSitePage('/');
  const [
    content,
    categories,
    cities,
    countryNames,
    stats,
    countries,
    rating,
    trustpilot,
    testimonials,
  ] = await Promise.all([
    getPageContent('home'),
    getCategories(),
    getCities(),
    getCountryNames(),
    getDirectoryStats(),
    getCountryCounts(),
    getSiteRating(),
    getTrustpilotUrl(),
    getTestimonials(),
  ]);

  const cityMarkets = pickHomeCities(cities, stats.listingsByCity);
  const listings = content.top_rated.visible
    ? await getHomeListings(
        {
          categories: new Map(categories.map((c) => [c.id, c.name])),
          cities: new Map(cities.map((c) => [c.id, c.name])),
          countries: countryNames,
        },
        {
          featured: Number(content.top_rated.featured_count),
          verified: Number(content.top_rated.verified_count),
        },
      )
    : null;

  return (
    <PageParts
      route="/"
      hero={<Hero content={content.hero} categories={categories} cities={cities} />}
      faq={{ part: 'faq', items: content.faq.items }}
      parts={{
        stats: content.stats.visible ? (
          <HeroStats
            content={content.stats}
            stats={stats}
            rating={rating}
            trustpilot={trustpilot}
          />
        ) : null,
        top_rated: content.top_rated.visible ? (
          <TopRated content={content.top_rated} listings={listings} stats={stats} />
        ) : null,
        countries: content.countries.visible ? (
          <Countries content={content.countries} countries={countries} />
        ) : null,
        story: content.story.visible ? <Story content={content.story} stats={stats} /> : null,
        why_choose: content.why_choose.visible ? <WhyChoose content={content.why_choose} /> : null,
        cities: content.cities.visible ? (
          <Cities content={content.cities} markets={cityMarkets} counts={stats.listingsByCity} />
        ) : null,
        services: content.services.visible ? (
          <Services content={content.services} categories={categories} />
        ) : null,
        how_it_works: content.how_it_works.visible ? (
          <HowItWorks content={content.how_it_works} />
        ) : null,
        grow_visibility: content.grow_visibility.visible ? (
          <GrowVisibility content={content.grow_visibility} />
        ) : null,
        helping_customers: content.helping_customers.visible ? (
          <HelpingCustomers content={content.helping_customers} />
        ) : null,
        cta_banner: content.cta_banner.visible ? <CtaBanner content={content.cta_banner} /> : null,
        testimonials: content.testimonials.visible ? (
          <ClientTestimonials content={content.testimonials} items={testimonials} />
        ) : null,
        faq: content.faq.visible ? <Faq content={content.faq} /> : null,
        final_cta: content.final_cta.visible ? <FinalCta content={content.final_cta} /> : null,
      }}
    />
  );
}
