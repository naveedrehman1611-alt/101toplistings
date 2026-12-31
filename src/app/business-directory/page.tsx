import type { Metadata } from 'next';
import { findSection, getCategories, getCities, getPageSections } from '@/lib/queries';
import {
  BROWSE_PER_PAGE,
  browseListings,
  getDirectoryFacets,
  parseBrowseSort,
  type BrowseRow,
} from '@/lib/browse';
import { getCitiesByCountry } from '@/lib/locations';
import { ListingCard } from '@/components/listing-card';
import { MAX_PAGE, parsePage } from '@/components/results';
import { Button, EmptyState } from '@/components/ui';
import { PageParts, SiteHero, openSitePage } from '@/components/site-page';
import { DirectoryCta } from '@/components/browse/directory-cta';
import { DirectoryFilters } from '@/components/browse/directory-filters';
import { DirectorySummary } from '@/components/browse/directory-summary';
import { listingsHref, type ListingsParams } from '@/components/browse/href';
import { ListingRow } from '@/components/browse/listing-row';
import { OwnBusinessCard } from '@/components/browse/own-business-card';
import { Pager } from '@/components/browse/pager';
import { ResultsToolbar } from '@/components/browse/results-toolbar';
import { getDirectoryStats } from '@/lib/directory-stats';
import { seoMetadata } from '@/lib/seo';
import { getPageContent } from '@/lib/content/get';
import type { CardsContent } from '@/lib/content/pages/directory';
import { paragraphs } from '@/lib/content/schema';
import { InlineMarkdown } from '@/components/markdown';
import { Icon } from '@/components/icon';

export const revalidate = 3600;

const TITLE = 'Free Business Directory – Browse & List Businesses';
const DESCRIPTION =
  'A free business directory: browse businesses by category and city, or add a free business listing to reach more customers online.';

type SearchParams = {
  page?: string;
  sort?: string;
  q?: string;
  category?: string;
  country?: string;
  city?: string;
  rating?: string;
  verified?: string;
  view?: string;
};

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const sp = await searchParams;
  // Filtered views are near-duplicates of /business-directory; category and city pages
  // are the indexable versions of the same filters. Noindex, so no canonical either.
  const filtered = Boolean(
    sp.q || sp.category || sp.country || sp.city || sp.rating || sp.verified || sp.view,
  );
  return seoMetadata('/business-directory', {
    title: TITLE,
    description: DESCRIPTION,
    robots: filtered ? { index: false, follow: true } : undefined,
    openGraph: { title: TITLE, description: DESCRIPTION },
    twitter: { card: 'summary_large_image', title: TITLE },
  });
}

export default async function ListingsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await openSitePage('/business-directory');
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const sort = parseBrowseSort(sp.sort);
  // A parameter given twice arrives as an array; only a plain value counts.
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 100) || undefined : undefined;
  const rating = sp.rating === '4' ? 4 : sp.rating === '3' ? 3 : undefined;
  const verified = sp.verified === '1';
  const view = sp.view === 'list' ? 'list' : undefined;

  const [sections, categories, cities, content, shared, stats, places] = await Promise.all([
    getPageSections('listings'),
    getCategories(),
    getCities(),
    getPageContent('business_directory'),
    getPageContent('directory_shared'),
    getDirectoryStats(),
    getCitiesByCountry(),
  ]);
  const { hero, summary, empty, about, faq, own_business, cta } = content;
  // Filters travel as slugs so the URL stays readable; unknown slugs are ignored.
  const cat = categories.find((c) => c.slug === sp.category);
  const city = cities.find((c) => c.slug === sp.city);
  // The city decides: an old ?city= link has no country, and a mismatched one is corrected.
  const country = city
    ? places.find((p) => p.cities.some((c) => c.id === city.id))?.country
    : places.find((p) => p.country.slug === sp.country)?.country;
  // The summary describes the whole directory, so it is read once and shown on
  // the first page only rather than repeated above every page of results.
  const [{ rows, total }, facets] = await Promise.all([
    browseListings({
      query: q,
      categoryId: cat?.id,
      cityId: city?.id,
      // The city is the narrower filter, so the country adds nothing to it.
      countryId: city ? undefined : country?.id,
      minRating: rating,
      verifiedOnly: verified,
      sort,
      page,
      categories,
      cities,
      now: new Date(),
    }),
    page === 1 ? getDirectoryFacets(categories, cities) : null,
  ]);

  const filtered = Boolean(q || cat || country || city || rating || verified);
  const params: ListingsParams = {
    q,
    category: cat?.slug,
    country: country?.slug,
    city: city?.slug,
    rating,
    verified,
    sort,
    view,
  };
  const countryNames = new Map(
    places.flatMap((p) => p.cities.map((c) => [c.id, p.country.name] as const)),
  );
  // The explainer and FAQs describe the directory itself, so they sit on the
  // indexable view only: the first page with no filters.
  const showGuide = page === 1 && !filtered;
  const aboutParas = showGuide && about.visible ? paragraphs(about.body) : [];
  const faqs =
    showGuide && faq.visible ? faq.items.filter((f) => f.question.trim() && f.answer.trim()) : [];
  const pages = Math.min(MAX_PAGE, Math.max(1, Math.ceil(total / BROWSE_PER_PAGE)));
  const offset = (page - 1) * BROWSE_PER_PAGE;
  // A header kept in Admin → Pages (the older page sections) is shown until the hero
  // is saved in Admin → Content; from then on the Content copy wins.
  const header = hero.edited ? undefined : findSection(sections, 'header');
  // A header kept in Admin → Pages still wins, as it did before the copy was editable here.
  const heading = header?.heading ?? hero.heading;

  return (
    <PageParts
      route="/business-directory"
      // Like the explainer, what was added in the admin is about the directory itself.
      extras={showGuide}
      hero={
        <SiteHero
          route="/business-directory"
          schema={false}
          trail={[{ label: 'Home', href: '/' }, { label: heading }]}
          eyebrow={hero.eyebrow}
          heading={heading}
          subheading={header?.subheading ?? (hero.intro || undefined)}
          stats={
            filtered
              ? undefined
              : // The same figures as the homepage and About page (lib/directory-stats).
                [
                  { value: stats.businessesListed, label: hero.stat_businesses_listed },
                  { value: stats.citiesWithListings, label: hero.stat_cities_with_listings },
                  { value: stats.categoriesAvailable, label: hero.stat_categories_available },
                ].filter((s): s is { value: number; label: string } => s.value !== null)
          }
        />
      }
      bands={[
        {
          parts: ['results', 'summary', 'about', 'faq', 'cta'],
          className: 'container-page space-y-16 py-10 md:py-12',
        },
      ]}
      faq={{ part: 'faq', items: faqs }}
      parts={{
        // On a phone: filters, results, then the "own a business" box.
        results: (
          <div className="grid items-start gap-6 lg:grid-cols-[270px_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
            <DirectoryFilters
              // Fresh fields for every address, so Back, Reset and the chips below show in them.
              key={listingsHref({ ...params, sort: undefined, view: undefined })}
              params={params}
              categories={categories.map(({ id, parent_id, slug, name }) => ({
                id,
                parent_id,
                slug,
                name,
              }))}
              countries={places.map((p) => ({
                slug: p.country.slug,
                name: p.country.name,
                cities: p.cities.map(({ slug, name }) => ({ slug, name })),
              }))}
              labels={shared.filters}
            />

            <section
              aria-labelledby="results-heading"
              className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1"
            >
              <h2 id="results-heading" className="sr-only">
                Listings
              </h2>
              {rows.length > 0 ? (
                <>
                  <ResultsToolbar
                    total={total}
                    sort={sort}
                    params={params}
                    labels={shared.results}
                  />
                  {view === 'list' ? (
                    <ol start={offset + 1} className="mt-5 space-y-4">
                      {rows.map((row, i) => (
                        <li key={row.id}>
                          <ListingRow row={row} rank={offset + i + 1} labels={shared.cards} />
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <ul className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                      {rows.map((row) => (
                        <li key={row.id} className="grid min-w-0">
                          <DirectoryCard
                            row={row}
                            countryName={row.cityId ? countryNames.get(row.cityId) : undefined}
                            labels={shared.cards}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-8">
                    <Pager page={page} pages={pages} params={params} labels={shared.results} />
                  </div>
                </>
              ) : page > 1 ? (
                // A page number past the end of the list, usually from an old link.
                <EmptyState
                  title={empty.past_end_title}
                  body={empty.past_end_body}
                  action={
                    <Button href={listingsHref({ ...params, page: undefined })}>
                      {empty.past_end_button}
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  title={filtered ? empty.filtered_title : empty.empty_title}
                  body={filtered ? empty.filtered_body : empty.empty_body}
                  action={
                    filtered ? (
                      <Button href="/business-directory" variant="ghost">
                        {empty.clear_button}
                      </Button>
                    ) : undefined
                  }
                />
              )}
            </section>

            {own_business.visible ? <OwnBusinessCard content={own_business} /> : null}
          </div>
        ),
        summary:
          facets && summary.visible ? (
            <DirectorySummary facets={facets} stats={stats} params={params} content={summary} />
          ) : null,
        about: aboutParas.length ? (
          <section aria-labelledby="directory-about" className="max-w-3xl">
            <h2 id="directory-about" className="font-headline-md text-headline-md text-on-surface">
              {about.heading}
            </h2>
            <div className="font-body-md text-body-md text-on-surface-variant mt-4 space-y-4">
              {aboutParas.map((p, i) => (
                <p key={i}>
                  <InlineMarkdown text={p} />
                </p>
              ))}
            </div>
            {about.button.label && about.button.href ? (
              <div className="mt-6">
                <Button href={about.button.href}>{about.button.label} →</Button>
              </div>
            ) : null}
          </section>
        ) : null,
        faq: faqs.length ? (
          <section aria-labelledby="directory-faq" className="max-w-3xl">
            <h2 id="directory-faq" className="font-headline-md text-headline-md text-on-surface">
              {faq.heading}
            </h2>
            <div className="mt-6 flex flex-col gap-3">
              {faqs.map((f, i) => (
                <details key={i} className="surface-card group p-5">
                  <summary className="font-title-md text-title-md text-on-surface flex cursor-pointer list-none items-center justify-between gap-4">
                    {f.question}
                    <Icon
                      name="expand_more"
                      className="text-secondary transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <p className="font-body-md text-body-md text-on-surface-variant mt-3">
                    <InlineMarkdown text={f.answer} />
                  </p>
                </details>
              ))}
            </div>
          </section>
        ) : null,
        cta: cta.visible ? <DirectoryCta content={cta} /> : null,
      }}
    />
  );
}

/** One result as the site-wide card. */
function DirectoryCard({
  row,
  countryName,
  labels,
}: {
  row: BrowseRow;
  countryName?: string;
  labels: CardsContent;
}) {
  const open = row.open;
  return (
    <ListingCard
      listing={{
        id: row.id,
        slug: row.slug,
        name: row.name,
        tagline: null,
        category_id: null,
        city_id: row.cityId,
        latitude: null,
        longitude: null,
        rating_average: row.rating,
        review_count: row.reviewCount,
        is_featured: row.isFeatured,
        published_at: null,
        distance_km: null,
        cover_url: row.coverUrl,
        total_count: 0,
      }}
      cityName={row.city?.name}
      countryName={countryName}
      categoryName={row.category?.name}
      logoUrl={row.logoUrl}
      website={row.website}
      highlight={{
        description: row.description,
        phone: row.phone,
        website: row.website,
        verified: row.verified,
      }}
      status={
        open ? (
          <span
            className={`font-badge text-badge inline-flex items-center rounded-full px-3 py-1 shadow-xs ${
              open === 'open' ? 'text-verified-teal bg-white' : 'text-secondary bg-white'
            }`}
          >
            {open === 'open' ? labels.open_now : labels.closed}
          </span>
        ) : null
      }
      labels={labels}
    />
  );
}
