import type { Metadata } from 'next';
import {
  getCategories,
  getCities,
  getCityListingCounts,
  getSettings,
  settingText,
} from '@/lib/queries';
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

  const cityMarkets = pickHomeCities(cities);
  const [listings, cityCounts] = await Promise.all([
    content.top_rated.visible
      ? getHomeListings(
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
      : null,
    getCityListingCounts(cityMarkets.flatMap((m) => m.cities.map((c) => c.id))),
  ]);

  const categorySlugs = new Set(categories.map((c) => c.slug));

  return (
    <>
      <Hero content={content.hero} categories={categories} cities={cities} />
      {content.stats.visible ? (
        <HeroStats content={content.stats} stats={stats} rating={rating} trustpilot={trustpilot} />
      ) : null}
      {content.top_rated.visible ? (
        <TopRated content={content.top_rated} listings={listings} stats={stats} />
      ) : null}
      {content.countries.visible ? (
        <Countries content={content.countries} countries={countries} />
      ) : null}
      {content.story.visible ? <Story content={content.story} stats={stats} /> : null}
      {content.why_choose.visible ? <WhyChoose content={content.why_choose} /> : null}
      {content.cities.visible ? (
        <Cities content={content.cities} markets={cityMarkets} counts={cityCounts} />
      ) : null}
      {content.services.visible ? (
        <Services content={content.services} categorySlugs={categorySlugs} />
      ) : null}
      {content.how_it_works.visible ? <HowItWorks content={content.how_it_works} /> : null}
      {content.grow_visibility.visible ? (
        <GrowVisibility content={content.grow_visibility} />
      ) : null}
      {content.helping_customers.visible ? (
        <HelpingCustomers content={content.helping_customers} />
      ) : null}
      {content.cta_banner.visible ? <CtaBanner content={content.cta_banner} /> : null}
      {content.testimonials.visible ? (
        <ClientTestimonials content={content.testimonials} items={testimonials} />
      ) : null}
      {content.faq.visible ? <Faq content={content.faq} /> : null}
      {content.final_cta.visible ? <FinalCta content={content.final_cta} /> : null}
    </>
  );
}
