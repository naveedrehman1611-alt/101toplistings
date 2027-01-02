import type { Metadata } from 'next';
import {
  getAllListingSlugs,
  getApprovedReviews,
  getCategories,
  getCities,
  getListing,
  getListingAmenities,
  getListingImages,
  getOpeningHours,
  getReviewBreakdown,
  getSettings,
  getSimilarListings,
  settingText,
  type Category,
  type City,
  type ListingDetail,
} from '@/lib/queries';
import { SITE_URL } from '@/lib/supabase';
import { SHARE_IMAGE, pageMetadata, titleWithBrand, withoutBrandSuffix } from '@/lib/seo';
import { redirectOrNotFound, redirectToLowercase } from '@/lib/redirects';
import { DAYS } from '@/lib/hours';
import { ListingHero } from '@/components/listing/listing-hero';
import { ListingDescription } from '@/components/listing/listing-description';
import { ListingReviews } from '@/components/listing/listing-reviews';
import { ListingGallery } from '@/components/listing/listing-gallery';
import { ListingInformation } from '@/components/listing/listing-information';
import { ListingHours } from '@/components/listing/listing-hours';
import { ListingCategories } from '@/components/listing/listing-categories';
import { ListingAuthor } from '@/components/listing/listing-author';
import { ContactAuthorForm } from '@/components/listing/contact-author-form';
import { ListingContactCard } from '@/components/listing/listing-contact-card';
import { ListingLocation } from '@/components/listing/listing-location';
import { ListingReport } from '@/components/listing/listing-report';
import { ListingServices } from '@/components/listing/listing-services';
import { ListingTabs } from '@/components/listing/listing-tabs';
import { ListingMobileBar } from '@/components/listing/mobile-bar';
import { coordinates, directionsHref, socialLinks } from '@/components/listing/place';
import { SimilarListings } from '@/components/listing/similar-listings';
import { SubmitListingCta } from '@/components/listing/submit-listing-cta';
import { jsonLdHtml } from '@/lib/json-ld';
import { getPageContent } from '@/lib/content/get';
import { getCityCountry, getCityTimeZones, getCountryNames } from '@/lib/locations';

export const revalidate = 86400;

// Prerender the newest listings only. Anything outside this window is rendered
// on first request and then cached by ISR for `revalidate` seconds, so build
// time and build-time egress stay flat as the directory grows.
const PRERENDER_LIMIT = 200;

export async function generateStaticParams() {
  const slugs = await getAllListingSlugs(PRERENDER_LIMIT);
  return slugs.map((slug) => ({ slug }));
}

/** Category and city rows for a listing. Both lists are cached per request. */
async function taxonomyFor(listing: ListingDetail) {
  const [categories, cities] = await Promise.all([getCategories(), getCities()]);
  const byId = <T extends { id: string }>(rows: T[], id: string | null) =>
    id ? rows.find((r) => r.id === id) : undefined;
  return {
    categories,
    cities,
    category: byId<Category>(categories, listing.category_id),
    subcategory: byId<Category>(categories, listing.subcategory_id),
    city: byId<City>(cities, listing.city_id),
  };
}

/** Cuts at a word boundary so a meta description never ends mid-word. */
function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : cut.length)}…`;
}

/**
 * "{Name} – {Category} in {City}. {Tagline} Address, phone, opening hours and
 * reviews." A template rather than a raw cut of the description, which can
 * start anywhere and read as nothing in a search result.
 */
function listingDescription(listing: ListingDetail, category?: string, city?: string): string {
  if (listing.seo_description) return listing.seo_description;
  const what = [category, city ? `in ${city}` : null].filter(Boolean).join(' ');
  const tagline = listing.tagline?.trim();
  const parts = [
    what ? `${listing.name} – ${what}.` : `${listing.name}.`,
    tagline ? (/[.!?]$/.test(tagline) ? tagline : `${tagline}.`) : null,
    'Address, phone, opening hours and reviews.',
  ];
  return clip(parts.filter(Boolean).join(' '), 160);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const listing = await getListing(slug);
  if (!listing) return { title: 'Not found' };
  const [{ category, city }, images, settings] = await Promise.all([
    taxonomyFor(listing),
    getListingImages(listing.id),
    getSettings(),
  ]);

  const brand = settingText(settings, 'brand.name', 'RankYouSite');
  // An SEO title typed with the brand must not get it a second time from the layout.
  const title = withoutBrandSuffix(listing.seo_title?.trim() || listing.name, brand);
  const description = listingDescription(listing, category?.name, city?.name);
  const url = `${SITE_URL}/listing/${listing.slug}`;
  const image = images.cover ?? images.logo ?? images.gallery[0] ?? null;
  const ogImage = image
    ? {
        url: image.url,
        alt: image.alt ?? listing.name,
        ...(image.width && image.height ? { width: image.width, height: image.height } : {}),
      }
    : null;

  // pageMetadata fills in the rest of the share tags (the Twitter card copies
  // these Open Graph values, image alt and size included, and adds the X account).
  return pageMetadata(url, {
    title: titleWithBrand(title, brand),
    description,
    alternates: { canonical: url },
    robots: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
      'max-video-preview': -1,
    },
    openGraph: {
      type: 'website',
      title,
      description,
      url,
      siteName: brand,
      locale: 'en_US',
      // No listing photo: fall back to the site-wide share image.
      images: [ogImage ?? SHARE_IMAGE],
    },
  });
}

export default async function ListingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const listing = await getListing(slug);
  // A retired slug may have a stored redirect; otherwise this renders the 404.
  if (!listing) {
    await redirectToLowercase('/listing', slug, getListing);
    return redirectOrNotFound(`/listing/${encodeURIComponent(slug)}`);
  }

  const [
    { categories, cities, category, subcategory, city },
    hours,
    reviews,
    images,
    similar,
    c,
    shared,
    country,
    countryNames,
    timeZones,
    amenities,
  ] = await Promise.all([
    taxonomyFor(listing),
    getOpeningHours(listing.id),
    getApprovedReviews(listing.id),
    getListingImages(listing.id),
    getSimilarListings(listing),
    getPageContent('listing_page'),
    getPageContent('directory_shared'),
    getCityCountry(listing.city_id),
    getCountryNames(),
    getCityTimeZones(),
    getListingAmenities(listing.id),
  ]);
  const breakdown = await getReviewBreakdown(listing, reviews);

  const url = `${SITE_URL}/listing/${listing.slug}`;
  const cityNames = new Map(cities.map((c) => [c.id, c.name]));
  const categoryLinks = new Map(categories.map((c) => [c.id, { name: c.name, slug: c.slug }]));

  // Home › Category › City › Business — the same trail is emitted as BreadcrumbList.
  const trail = [
    { label: 'Home', href: '/' },
    ...(category ? [{ label: category.name, href: `/category/${category.slug}` }] : []),
    ...(city ? [{ label: city.name, href: `/city/${city.slug}` }] : []),
    { label: listing.name },
  ];

  // §7.5.8 / criterion 48: emit only what is real and visible on the page.
  const business: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    '@id': `${url}#business`,
    name: listing.name,
    url,
  };
  if (listing.description) business.description = listing.description;
  if (listing.email) business.email = listing.email.toLowerCase();
  if (listing.address) {
    business.address = {
      '@type': 'PostalAddress',
      streetAddress: listing.address,
      addressLocality: city?.name,
      postalCode: listing.postal_code ?? undefined,
      addressCountry: country?.iso2 ?? country?.name,
    };
  }
  if (listing.latitude !== null && listing.longitude !== null) {
    business.geo = {
      '@type': 'GeoCoordinates',
      latitude: listing.latitude,
      longitude: listing.longitude,
    };
  }
  if (hours.length > 0) {
    business.openingHoursSpecification = hours
      .filter((h) => !h.is_closed)
      .map((h) => ({
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: DAYS[h.day_of_week],
        opens: h.is_24h ? '00:00' : h.opens_at,
        closes: h.is_24h ? '23:59' : h.closes_at,
      }));
  }
  // Never emit aggregateRating when there are no reviews — the reference site's defect.
  if (listing.review_count > 0 && listing.rating_average !== null) {
    business.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: listing.rating_average,
      reviewCount: listing.review_count,
      bestRating: 5,
      worstRating: 1,
    };
  }
  // Only reviews shown on the page, and only those with a named author, which
  // Review markup requires.
  const namedReviews = reviews.filter((r) => r.author_name).slice(0, 10);
  if (namedReviews.length > 0) {
    business.review = namedReviews.map((r) => ({
      '@type': 'Review',
      author: { '@type': 'Person', name: r.author_name },
      datePublished: r.created_at.slice(0, 10),
      reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 },
      ...(r.title ? { name: r.title } : {}),
      ...(r.body ? { reviewBody: r.body } : {}),
    }));
  }
  if (images.cover || images.gallery.length > 0) {
    business.image = [images.cover, ...images.gallery].flatMap((m) => (m ? [m.url] : []));
  }
  if (images.logo) business.logo = images.logo.url;
  const profiles = socialLinks(listing.social_links);
  if (profiles.length > 0) business.sameAs = profiles.map((s) => s.href);

  const breadcrumbList = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.label,
      item: c.href ? `${SITE_URL}${c.href}` : url,
    })),
  };

  const place = [city?.name, city ? country?.name : null].filter(Boolean).join(', ') || null;
  const timeZone = (listing.city_id && timeZones.get(listing.city_id)) || null;
  const directions = directionsHref(listing, city?.name ?? null, country?.name ?? null);
  const rating = listing.review_count > 0 ? listing.rating_average : null;
  const statusLabels = { open: c.hours.open_now, closed: c.hours.closed_now };
  // Only the sections that have something to show; the conditions are theirs.
  const tabs = [
    { id: 'about', shown: Boolean(listing.description?.trim() || place || rating !== null) },
    { id: 'services', shown: listing.services.length > 0 || amenities.length > 0 },
    { id: 'gallery', shown: images.gallery.length > 0 },
    {
      id: 'location',
      shown: Boolean(
        listing.address?.trim() || place || coordinates(listing.latitude, listing.longitude),
      ),
    },
    { id: 'reviews', shown: true },
  ] as const;

  return (
    <div className="pb-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(business)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(breadcrumbList)} />

      <ListingHero
        listing={listing}
        trail={trail}
        categoryName={category?.name ?? null}
        place={place}
        hours={hours}
        timeZone={timeZone}
        cover={images.cover}
        logo={images.logo}
        shareUrl={url}
        labels={c.actions}
        statusLabels={statusLabels}
      />
      <ListingTabs
        label={`Sections of ${listing.name}`}
        tabs={tabs.filter((t) => t.shown).map((t) => ({ id: t.id, label: c.tabs[t.id] }))}
      />

      <div className="container-page mt-7">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 space-y-6">
            <ListingDescription
              name={listing.name}
              text={listing.description}
              place={place}
              rating={rating}
              labels={c.description}
            />
            <ListingServices
              services={listing.services}
              amenities={amenities}
              labels={c.services}
            />
            <ListingGallery images={images.gallery} name={listing.name} labels={c.gallery} />
            <ListingLocation
              listing={listing}
              cityName={city?.name ?? null}
              place={place}
              directions={directions}
              labels={c.information}
            />
            <ListingReviews
              listing={listing}
              reviews={reviews}
              breakdown={breakdown}
              labels={c.reviews}
              formLabels={c.review_form}
            />
            <ContactAuthorForm
              listingId={listing.id}
              slug={listing.slug}
              name={listing.name}
              labels={c.contact}
            />
          </div>

          <aside className="min-w-0 space-y-6">
            {c.contact_card.visible ? (
              <ListingContactCard name={listing.name} labels={c.contact_card} />
            ) : null}
            <ListingInformation
              listing={listing}
              cityName={city?.name ?? null}
              labels={c.information}
            />
            <ListingHours hours={hours} timeZone={timeZone} labels={c.hours} />
            {c.categories.visible ? (
              <ListingCategories
                heading={c.categories.heading}
                categories={[category, subcategory].flatMap((cat) =>
                  cat ? [{ name: cat.name, slug: cat.slug }] : [],
                )}
              />
            ) : null}
            {c.author.visible ? (
              <ListingAuthor listing={listing} logo={images.logo} labels={c.author} />
            ) : null}
            {c.report_box.visible ? (
              <ListingReport slug={listing.slug} labels={c.report_box} />
            ) : null}
          </aside>
        </div>

        {c.similar.visible ? (
          <SimilarListings
            listings={similar}
            cityNames={cityNames}
            countryNames={countryNames}
            timeZones={timeZones}
            categories={categoryLinks}
            viewAllHref={category ? `/category/${category.slug}` : '/business-directory'}
            labels={c.similar}
            cardLabels={shared.cards}
            statusLabels={statusLabels}
          />
        ) : null}
        {c.cta.visible ? <SubmitListingCta content={c.cta} /> : null}
      </div>
      <ListingMobileBar
        contact={c.actions.contact}
        directionsLabel={c.information.directions}
        directions={directions}
      />
    </div>
  );
}
