import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Icon, type IconName } from '@/components/icon';
import { InlineMarkdown } from '@/components/markdown';
import type { Category, City } from '@/lib/queries';
import { MAX_FLAT_OPTIONS, byInitial, categoryTree } from '@/lib/select-groups';
import type { SectionValues } from '@/lib/content/schema';
import type { HOME_PAGE } from '@/lib/content/pages/home';
import { lines } from '@/lib/content/schema';

export type HeroContent = SectionValues<(typeof HOME_PAGE)['sections']['hero']>;

/**
 * A category page when the directory has that category, otherwise a keyword
 * search, so a pill or tile never links to a 404.
 */
export function categoryHref(slugs: ReadonlySet<string>, slug: string, keyword: string): string {
  return slugs.has(slug) ? `/category/${slug}` : `/search?q=${encodeURIComponent(keyword)}`;
}

/**
 * The strip left of the photo. In the mockup the skyline carries on, darkened,
 * behind the heading, but the photo asset stops at its left edge; this paints
 * the mockup's colours there (top to bottom) under a navy fade from the left
 * and the bottom. The bottom fade matches the photo's, so both sink into the
 * navy together. The photo's masked left 60px blend into the strip's last 60px.
 */
const SKYLINE_FADE = [
  'linear-gradient(to top, var(--color-hero-navy), var(--color-hero-navy) 8%, transparent 45%)',
  'linear-gradient(to right, var(--color-hero-navy), transparent 380px)',
  'linear-gradient(to bottom, #0c5285, #135a8e 10%, #206194 20%, #396d97 30%, #4f7699 37%, #597796 46%, #5a6a80 52%, #576071 59%, #364b66 64%, #283c55 71%, #1c3036 79%, #11252a 85%, #33495f 91%, #2a4b6d)',
].join(', ');

const FIELD =
  'flex h-12 min-w-0 items-center gap-3.5 rounded-[10px] border border-[#e3e8ef] bg-white px-3.5 focus-within:border-hero-green focus-within:ring-2 focus-within:ring-hero-green/25';

// Below md the controls use 16px text: iOS Safari zooms into any smaller field on focus.
const CONTROL =
  'h-full w-full min-w-0 bg-transparent text-sm text-on-surface focus:outline-hidden max-md:text-base';

// Native select, restyled: the chevron is drawn over its right padding, and the
// text is grey while the "All …" option is chosen.
const SELECT = `${CONTROL} cursor-pointer appearance-none truncate pr-7 has-[option[value='']:checked]:text-[#4b5563] [&_optgroup]:text-on-surface [&_option]:text-on-surface`;

type Option = { slug: string; name: string };
type CategoryOption = Pick<Category, 'id' | 'parent_id' | 'slug' | 'name'>;

/** One option per slug: the form submits slugs, as /search expects. */
function option(o: Option) {
  return (
    <option key={o.slug} value={o.slug}>
      {o.name}
    </option>
  );
}

/**
 * The category options in <optgroup>s, as on the directory filters
 * (src/components/listing-filters.tsx): flat, the full tree is far past the 60
 * children a <select> may have before an audit flags excessive DOM width. A
 * parent with subcategories heads its own group and stays selectable as its
 * group's first option (its results include the subcategories).
 */
function categoryOptions(categories: CategoryOption[]) {
  return categoryTree(categories).map(({ root, children }) =>
    children.length ? (
      <optgroup key={root.slug} label={root.name}>
        {option(root)}
        {children.map(option)}
      </optgroup>
    ) : (
      option(root)
    ),
  );
}

/** The city options, grouped by first letter once the list is too long to leave flat. */
function cityOptions(cities: Option[]) {
  return cities.length > MAX_FLAT_OPTIONS
    ? byInitial(cities).map((group) => (
        <optgroup key={group.label} label={group.label}>
          {group.items.map(option)}
        </optgroup>
      ))
    : cities.map(option);
}

function FilterSelect({
  id,
  name,
  label,
  icon,
  allLabel,
  children,
  className,
}: {
  id: string;
  name: string;
  label: string;
  icon: IconName;
  allLabel: string;
  /** The <option>s (and <optgroup>s) after the "All …" option. */
  children: ReactNode;
  className: string;
}) {
  return (
    <div className={`${FIELD} relative ${className}`}>
      <Icon name={icon} size={22} className="text-[#3b4a5f]" />
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select id={id} name={name} defaultValue="" className={SELECT}>
        <option value="">{allLabel}</option>
        {children}
      </select>
      <Icon
        name="expand_more"
        size={18}
        className="pointer-events-none absolute right-2.5 text-[#3b4a5f]"
      />
    </div>
  );
}

export function Hero({
  content: c,
  categories,
  cities,
}: {
  content: HeroContent;
  categories: CategoryOption[];
  cities: Pick<City, 'slug' | 'name'>[];
}) {
  // The badge wraps at " + " on narrow phones, as the original markup did.
  const [badgeHead, ...badgeTail] = c.badge.split(' + ');
  return (
    <section className="bg-hero-navy relative overflow-hidden text-white">
      {/* Decorative photo. The asset is the mockup's top-right corner, so from lg it
          sits there at the mockup's scale: the laptop ends just above the search card.
          Nudged up 1% to hide a light line along its top edge. Below lg it lies full
          width behind the text at 35%. */}
      <div
        aria-hidden={c.photo.alt ? undefined : true}
        className="pointer-events-none absolute inset-x-0 top-0 aspect-[910/756] -translate-y-[1%] opacity-35 lg:left-auto lg:w-[563px] lg:opacity-100"
      >
        <div
          className="absolute top-0 right-[calc(100%-60px)] hidden h-full w-[440px] lg:block"
          style={{ backgroundImage: SKYLINE_FADE }}
        />
        {/* The largest element in the first viewport, so the likely LCP element,
            on phones as well as desktop: fetched eagerly at high priority. React
            hoists a matching fetchpriority="high" preload into <head> for an eager
            <img>, which is why the Next 16 docs prefer this pair to `preload`,
            whose <link> carries no fetchpriority and starts at low image priority. */}
        <Image
          src={c.photo.src}
          alt={c.photo.alt}
          fill
          loading="eager"
          fetchPriority="high"
          sizes="(min-width: 1024px) 563px, 100vw"
          className="object-cover object-right-top lg:[mask-image:linear-gradient(to_right,transparent,black_60px)]"
        />
        <div className="from-hero-navy via-hero-navy/60 absolute inset-x-0 bottom-0 h-2/5 bg-linear-to-t from-8% via-35% to-transparent lg:h-[45%]" />
        {/* The box ends on a fractional pixel, which leaves a faint 1px seam under the
            strip; a navy band across strip and photo covers it. */}
        <div className="bg-hero-navy absolute -bottom-1 hidden h-2 lg:right-0 lg:-left-[380px] lg:block" />
      </div>

      <div className="container-page relative pt-10 pb-14 lg:pt-[73px]">
        <p className="border-hero-green-light/40 bg-hero-green-light/5 text-hero-green-light inline-block max-w-full rounded-2xl border px-[18px] py-[7px] text-[13px] font-semibold sm:rounded-full sm:text-[15px]">
          {/* Wraps before the "+" on narrow phones; the margins widen the gaps around it. */}
          <span className="me-1 whitespace-nowrap">{badgeHead}</span>
          {badgeTail.length ? (
            <>
              {' '}
              <span className="whitespace-nowrap">
                <span className="me-1">+</span> {badgeTail.join(' + ')}
              </span>
            </>
          ) : null}
        </p>

        <h1 className="font-display mt-6 text-[40px] leading-[1.03] font-extrabold tracking-tight sm:text-5xl lg:mt-[18px] lg:text-[64px]">
          {/* The {' '} between lines keeps words apart in the H1's text content
              (crawlers read "Listing. Get", not "Listing.Get"); `block` still breaks the lines. */}
          {lines(c.heading).map((line, i) => (
            <span key={i} className="block">
              {i > 0 ? ' ' : null}
              {line}
            </span>
          ))}
          {c.highlight ? <span className="text-hero-green-light block"> {c.highlight}</span> : null}
        </h1>

        {/* From lg the lines break where the mockup's do: no max-width gives both breaks. */}
        <p className="mt-4 max-w-[36rem] text-lg leading-[1.55] text-white/85">
          <InlineMarkdown text={c.intro} linkClassName="text-white underline hover:no-underline" />
        </p>

        <div className="mt-7 flex flex-wrap gap-3">
          {c.primary.label && c.primary.href ? (
            <Link
              href={c.primary.href}
              className="bg-hero-green hover:bg-hero-green-hover focus-visible:ring-hero-green inline-flex h-12 items-center justify-center rounded-lg px-6 text-base font-semibold text-white transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden"
            >
              {c.primary.label}
            </Link>
          ) : null}
          {c.secondary.label && c.secondary.href ? (
            <Link
              href={c.secondary.href}
              className="focus-visible:ring-hero-green-light inline-flex h-12 items-center justify-center rounded-lg border border-white/40 px-6 text-base font-semibold text-white transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:outline-hidden"
            >
              {c.secondary.label}
            </Link>
          ) : null}
        </div>

        <form
          action="/search"
          role="search"
          aria-label="Search businesses"
          className="mt-9 flex w-full max-w-[69rem] flex-col gap-3.5 rounded-2xl bg-white p-[11px] shadow-2xl md:grid md:grid-cols-2 lg:flex lg:flex-row"
        >
          <div className={`${FIELD} lg:flex-[1.5]`}>
            <Icon name="search" size={24} className="text-[#3b4a5f]" />
            <label htmlFor="hero-q" className="sr-only">
              Keyword
            </label>
            <input
              id="hero-q"
              name="q"
              type="search"
              placeholder={c.search_placeholder}
              className={`${CONTROL} appearance-none truncate placeholder:text-[#6b7280]`}
            />
          </div>
          <FilterSelect
            id="hero-category"
            name="category"
            label="Category"
            icon="grid_view"
            allLabel={c.category_all}
            className="lg:flex-1"
          >
            {categoryOptions(categories)}
          </FilterSelect>
          <FilterSelect
            id="hero-city"
            name="city"
            label="City"
            icon="location_on"
            allLabel={c.city_all}
            className="lg:flex-[1.2]"
          >
            {cityOptions(cities)}
          </FilterSelect>
          <button
            type="submit"
            className="bg-hero-green hover:bg-hero-green-hover focus-visible:ring-hero-green h-12 w-full shrink-0 rounded-lg text-base font-semibold text-white transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden lg:w-[188px]"
          >
            {c.search_button}
          </button>
        </form>

        {c.links.length ? (
          <p className="mt-4 text-sm text-white/75">
            {c.links
              .filter((l) => l.link.label && l.link.href)
              .map((l, i) => (
                <span key={i}>
                  {i > 0 ? (
                    <span aria-hidden className="mx-2">
                      ·
                    </span>
                  ) : null}
                  <Link
                    href={l.link.href}
                    className="underline-offset-4 hover:text-white hover:underline"
                  >
                    {l.link.label}
                  </Link>
                </span>
              ))}
          </p>
        ) : null}
      </div>
    </section>
  );
}
