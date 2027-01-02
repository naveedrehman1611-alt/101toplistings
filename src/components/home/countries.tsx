import Link from 'next/link';
import { CountryFlag } from '@/components/country-flag';
import type { CountryCount } from '@/lib/directory-stats';
import type { SectionValues } from '@/lib/content/schema';
import type { HOME_PAGE } from '@/lib/content/pages/home';

type CountriesContent = SectionValues<(typeof HOME_PAGE)['sections']['countries']>;

/** Four rows on a laptop; the rest sit behind the button. */
const FIRST = 24;

const GRID = 'grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3.5 lg:grid-cols-6';

function Cards({ items, c }: { items: CountryCount[]; c: CountriesContent }) {
  return (
    <ul className={GRID}>
      {items.map((country) => {
        const word = country.listings === 1 ? c.listing_one : c.listing_many;
        const count = country.listings.toLocaleString('en-US');
        return (
          <li key={country.slug} className="flex min-w-0">
            <Link
              href={`/business-directory?country=${country.slug}`}
              prefetch={false}
              aria-label={`${country.name}, ${count} ${word}`}
              className="bg-surface hover:border-primary-container focus-visible:outline-primary-container flex w-full min-w-0 flex-col items-center rounded-[14px] border border-[#d6e0ef] px-1 py-3 text-center transition-[border-color,box-shadow] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 sm:px-2.5 sm:py-4"
            >
              <CountryFlag
                iso2={country.iso2}
                name={country.name}
                className="my-1.5 h-[38px] w-[57px] sm:my-3.5 sm:h-14 sm:w-[84px]"
              />
              <span className="font-display text-on-surface mt-1 max-w-full text-[11.5px] leading-snug font-bold wrap-break-word min-[360px]:text-[13px] sm:text-base">
                {country.name}
              </span>
              <span className="text-secondary mt-0.5 text-xs sm:text-sm">
                <strong className="text-on-surface font-semibold">{count}</strong> {word}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Every country with a live listing, most first. The total is the sum of the
 * cards, so a listing without a country is not counted. Left out when the
 * counts could not be read.
 */
export function Countries({
  content: c,
  countries,
}: {
  content: CountriesContent;
  countries: CountryCount[] | null;
}) {
  if (!countries?.length) return null;
  const total = countries.reduce((sum, country) => sum + country.listings, 0);
  const intro = c.intro
    .replaceAll('{listings}', total.toLocaleString('en-US'))
    .replaceAll('{countries}', countries.length.toLocaleString('en-US'));
  const rest = countries.slice(FIRST);

  return (
    <section
      className="border-border-subtle border-t bg-white py-16 lg:py-20"
      aria-labelledby="home-countries"
    >
      <div className="container-page">
        <div className="mb-8 max-w-2xl">
          {c.eyebrow ? (
            <span className="font-label-sm text-label-sm text-primary-container font-semibold tracking-wider uppercase">
              {c.eyebrow}
            </span>
          ) : null}
          <h2
            id="home-countries"
            className="font-headline-lg text-headline-lg-mobile text-on-surface md:text-headline-lg mt-1"
          >
            {c.heading}
          </h2>
          {intro ? (
            <p className="font-body-md text-body-md text-on-surface-variant mt-2">{intro}</p>
          ) : null}
        </div>
        <Cards items={countries.slice(0, FIRST)} c={c} />
        {rest.length > 0 ? (
          // Opens without JavaScript, and its links are in the HTML either way.
          <details className="group mt-3.5 flex flex-col">
            <summary className="border-primary-container text-brand-900 hover:text-primary-container focus-visible:outline-primary-container mx-auto w-fit cursor-pointer list-none border-b-[1.5px] py-1 font-semibold group-open:hidden focus-visible:outline-2 focus-visible:outline-offset-4 [&::-webkit-details-marker]:hidden">
              {c.show_all || 'Show all countries'}
            </summary>
            <Cards items={rest} c={c} />
          </details>
        ) : null}
      </div>
    </section>
  );
}
