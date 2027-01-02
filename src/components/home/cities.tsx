import Link from 'next/link';
import { Icon, type IconName } from '@/components/icon';
import type { City } from '@/lib/queries';
import type { SectionValues } from '@/lib/content/schema';
import type { HOME_PAGE } from '@/lib/content/pages/home';
import { MIN_CITY_LISTINGS_TO_INDEX } from '@/lib/seo';
import { CityPhoto } from './city-photo';
import { CityTabs } from './city-tabs';
import { InlineMarkdown } from '@/components/markdown';

export type CitiesContent = SectionValues<(typeof HOME_PAGE)['sections']['cities']>;

/**
 * The markets the section has a tab for, in tab order, each with its cities in
 * tile order. Only cities whose own page can be indexed are shown (see
 * pickHomeCities), so a city drops out and comes back with its listings, and a
 * market with none of its cities gets no tab.
 */
const MARKETS: { key: string; label: string; cities: string[] }[] = [
  {
    key: 'pakistan',
    label: 'Pakistan',
    cities: ['lahore', 'karachi', 'islamabad', 'rawalpindi', 'faisalabad', 'multan'],
  },
  {
    key: 'uk',
    label: 'UK',
    cities: ['london', 'manchester', 'birmingham', 'edinburgh', 'glasgow'],
  },
  {
    key: 'usa',
    label: 'USA',
    cities: [
      'new-york',
      'los-angeles',
      'miami',
      'houston',
      'dallas',
      'atlanta',
      'phoenix',
      'las-vegas',
      'chicago',
    ],
  },
  {
    key: 'uae',
    label: 'UAE',
    cities: ['dubai', 'abu-dhabi', 'sharjah', 'ajman', 'ras-al-khaimah'],
  },
  {
    key: 'india',
    label: 'India',
    cities: ['mumbai', 'bengaluru', 'hyderabad'],
  },
  {
    key: 'europe',
    label: 'Europe',
    cities: ['paris', 'berlin', 'madrid', 'rome', 'amsterdam', 'barcelona', 'milan', 'munich'],
  },
];
const TILES_PER_MARKET = 8;

/**
 * A 960px-wide thumbnail of a Wikimedia Commons photo. `dir` is the hash path
 * Commons files the original under (the first one and two hex digits of the
 * MD5 of the file name), so the URL needs no lookup at request time. `alt`
 * says what the photo shows.
 */
function commons(dir: string, file: string, alt: string): CityPhoto {
  return {
    src: `https://upload.wikimedia.org/wikipedia/commons/thumb/${dir}/${file}/960px-${file}`,
    alt,
  };
}

type CityPhoto = { src: string; alt: string };

/** A real photo of each city (a landmark or its skyline), keyed by city slug. */
const IMAGES: Record<string, CityPhoto> = {
  lahore: commons(
    '3/32',
    'Badshahi_Masjid,_the_Royal_Mosque_in_Lahore,_Pakistan.jpg',
    'Badshahi Mosque, Lahore',
  ),
  karachi: commons('8/86', 'Mazar-e-Quaid_Karachi.jpg', 'Mazar-e-Quaid, Karachi'),
  multan: commons(
    '8/82',
    'Tomb_of_Shah_Rukn-e-Alam,_Multan,_Pakistan_2016.jpg',
    'Tomb of Shah Rukn-e-Alam, Multan',
  ),
  islamabad: commons('f/fe', 'Faisal_Mosque_islamabad_11.jpg', 'Faisal Mosque, Islamabad'),
  rawalpindi: commons('6/61', 'Gulshan_Dadn_Khan_Maseet,_Rawalpindi.JPG', 'A mosque in Rawalpindi'),
  faisalabad: commons(
    'f/f1',
    'Clock_Tower_Faisalabad_by_Usman_Nadeem.jpg',
    'Clock Tower, Faisalabad',
  ),
  london: commons(
    '8/86',
    'City_of_London,_seen_from_Tower_Bridge.jpg',
    'The City of London seen from Tower Bridge',
  ),
  manchester: commons('0/0d', 'Manchester_City_Skyline.jpg', 'Manchester city skyline'),
  birmingham: commons('5/5c', 'Library_of_Birmingham_(32958941706).jpg', 'Library of Birmingham'),
  edinburgh: commons(
    'f/fd',
    'Edinburgh_Castle_From_Princes_Street_Garden_001.jpg',
    'Edinburgh Castle from Princes Street Gardens',
  ),
  glasgow: commons(
    'c/cf',
    'Glasgow,_George_Square_mit_City_Chambers_(38584813792).jpg',
    'George Square and the City Chambers, Glasgow',
  ),
  'new-york': commons(
    'd/da',
    'Lower_Manhattan_Skyline_September_2021.jpg',
    'Lower Manhattan skyline, New York',
  ),
  'los-angeles': commons('8/88', 'Los_Angeles_Skyline.jpg', 'Los Angeles skyline'),
  chicago: commons(
    '7/70',
    'Chicago_Skyline_and_Lake_Michigan.JPG',
    'Chicago skyline and Lake Michigan',
  ),
  miami: commons('d/d8', 'Downtown_Miami_skyline_May_2011.jpg', 'Downtown Miami skyline'),
  houston: commons('e/e2', 'Houston,_Texas_Skyline_2017.jpg', 'Houston skyline'),
  dallas: commons('2/2e', 'Dallas_Texas_Skyline.jpg', 'Dallas skyline'),
  atlanta: commons('6/6b', 'Atlanta,_Georgia_Skyline.jpg', 'Atlanta skyline'),
  phoenix: commons('c/cf', 'Downtown_Phoenix_Skyline_(6974043971).jpg', 'Downtown Phoenix skyline'),
  'las-vegas': commons(
    '2/2b',
    'Las_Vegas_Strip,_Las_Vegas,_Nevada_(18009987788).jpg',
    'The Las Vegas Strip',
  ),
  mumbai: commons('d/d3', 'Gateway_of_India_-Mumbai.jpg', 'Gateway of India, Mumbai'),
  bengaluru: commons('6/69', 'Vidhana_Soudha_Bangalore.jpg', 'Vidhana Soudha, Bengaluru'),
  hyderabad: commons('b/b7', 'Charminar,_Hyderabad.JPG', 'Charminar, Hyderabad'),
  dubai: commons('1/10', 'Dubai_Skyline_2016.jpg', 'Dubai skyline'),
  'abu-dhabi': commons('9/9c', 'Abu_dhabi_skylines_2014.jpg', 'Abu Dhabi skyline'),
  sharjah: commons('0/08', 'Sharjah_city_skyline.jpg', 'Sharjah city skyline'),
  ajman: commons('0/0c', 'Ajman_Fort_Watchtower_and_Barjeel.jpg', 'Ajman Fort watchtower'),
  'ras-al-khaimah': commons(
    '9/9f',
    'Cloudy_evening_in_RAK_city.jpg',
    'Ras Al Khaimah city on a cloudy evening',
  ),
  paris: commons(
    'a/af',
    'Tour_eiffel_at_sunrise_from_the_trocadero.jpg',
    'The Eiffel Tower at sunrise from the Trocadéro, Paris',
  ),
  berlin: commons(
    '3/39',
    'Brandenburg_Gate_-_Brandenburger_Tor_-_Berlin_-_Germany_-_01.jpg',
    'Brandenburg Gate, Berlin',
  ),
  madrid: commons('c/c5', 'Madrid_Spain_Metropolis-Building-01.jpg', 'Metropolis Building, Madrid'),
  rome: commons(
    '5/53',
    'Colosseum_exterior_at_night,_Rome,_Italy_(Ank_Kumar)_01.jpg',
    'The Colosseum at night, Rome',
  ),
  amsterdam: commons(
    'e/ef',
    'Colorful_canal_houses_at_golden_hour_in_Damrak_avenue_Amsterdam_the_Netherlands.jpg',
    'Canal houses on the Damrak at golden hour, Amsterdam',
  ),
  barcelona: commons(
    '5/5c',
    'Sagrada_Familia,_Barcelona_(P1170676).jpg',
    'Sagrada Família, Barcelona',
  ),
  milan: commons('8/89', 'Cathedrale_duomo,_Milan.JPG', 'Milan Cathedral'),
  munich: commons(
    '6/6e',
    'Neues_Rathaus_Marienplatz_Munich.jpg',
    'Neues Rathaus on Marienplatz, Munich',
  ),
};

/** Tile icons, cycled by position so neighbouring tiles differ. */
const ICONS: IconName[] = ['location_city', 'apartment', 'account_balance', 'domain'];

export type CityMarket<T> = { key: string; label: string; cities: T[] };

/**
 * Each market's cities that the directory has and that search engines may
 * index: a page with fewer listings than MIN_CITY_LISTINGS_TO_INDEX is noindex,
 * and the homepage should not send visitors or crawlers there. `counts` is live
 * listings per city id; without it (the read failed) nothing is picked.
 */
export function pickHomeCities<T extends Pick<City, 'id' | 'slug'>>(
  cities: T[],
  counts: Record<string, number> | null,
): CityMarket<T>[] {
  const bySlug = new Map(cities.map((c) => [c.slug, c]));
  return MARKETS.flatMap((m) => {
    const picked = m.cities
      .flatMap((slug) => {
        const c = bySlug.get(slug);
        return c && (counts?.[c.id] ?? 0) >= MIN_CITY_LISTINGS_TO_INDEX ? [c] : [];
      })
      .slice(0, TILES_PER_MARKET);
    return picked.length ? [{ key: m.key, label: m.label, cities: picked }] : [];
  });
}

function CityTile({
  city,
  index,
  count,
  content: c,
}: {
  city: Pick<City, 'id' | 'slug' | 'name'>;
  index: number;
  count: number;
  content: CitiesContent;
}) {
  const image = IMAGES[city.slug];
  return (
    <Link
      href={`/city/${city.slug}`}
      className="group bg-on-background focus-visible:ring-primary-container focus-visible:ring-offset-surface-container relative flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-2xl p-4 shadow-md transition-all duration-300 hover:shadow-2xl focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden sm:p-6"
    >
      {/* A flat navy backdrop with the tile's icon as artwork. It sits under
          the photo, so it shows for a city with no photo yet and if the photo
          fails to load. */}
      <div
        aria-hidden
        className="bg-hero-navy absolute inset-0 grid place-items-center text-white/15 transition-transform duration-700 group-hover:scale-110"
      >
        <Icon name={ICONS[index % ICONS.length]} size={160} />
      </div>
      {/* The photo sits inside the link, so its alt says what it shows rather
          than being empty, which audits flag on an anchored image. */}
      {image ? <CityPhoto src={image.src} alt={image.alt} /> : null}
      <div aria-hidden className="bg-hero-navy/60 absolute inset-0" />
      <div className="relative z-10 flex flex-col">
        <span className="group-hover:bg-primary-container mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 text-white backdrop-blur-md transition-colors">
          <Icon name={ICONS[index % ICONS.length]} size={20} />
        </span>
        <h3 className="font-headline-sm text-headline-sm group-hover:text-primary-fixed text-white transition-colors">
          {city.name}
        </h3>
        <span className="font-label-sm text-label-sm mt-1 text-white/85">
          {count.toLocaleString('en-US')} {count === 1 ? c.listing_one : c.listing_many}
        </span>
      </div>
    </Link>
  );
}

export function Cities({
  content: c,
  markets,
  counts,
}: {
  content: CitiesContent;
  markets: CityMarket<Pick<City, 'id' | 'slug' | 'name'>>[];
  /** Live listings per city id. */
  counts: Record<string, number> | null;
}) {
  if (markets.length === 0) return null;

  return (
    <section className="bg-surface-container w-full px-6 py-20 lg:px-12">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <span className="font-label-sm text-label-sm text-primary-container font-semibold uppercase">
              {c.eyebrow}
            </span>
            <h2 className="font-headline-lg text-headline-lg-mobile text-on-surface md:text-headline-lg mt-1">
              {c.heading}
            </h2>
            <p className="font-body-md text-body-md text-on-surface-variant mt-2 max-w-2xl">
              <InlineMarkdown text={c.intro} />
            </p>
          </div>
        </div>

        <CityTabs
          label="Cities by country"
          allLabel={c.all_tab}
          markets={markets.map(({ key, label }) => ({ key, label }))}
          tiles={markets.flatMap((m) =>
            m.cities.map((city, i) => ({
              key: city.id,
              market: m.key,
              node: <CityTile city={city} index={i} count={counts?.[city.id] ?? 0} content={c} />,
            })),
          )}
        />
        {c.credit_link.label && c.credit_link.href ? (
          <p className="font-label-sm text-label-sm text-on-surface-variant mt-6">
            {c.credit_text ? <>{c.credit_text} </> : null}
            <a
              href={c.credit_link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-primary-container underline"
            >
              {c.credit_link.label}
            </a>
          </p>
        ) : null}
      </div>
    </section>
  );
}
