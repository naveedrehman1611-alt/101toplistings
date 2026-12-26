import Image from 'next/image';
import { Icon } from '@/components/icon';
import type { SectionValues } from '@/lib/content/schema';
import type { HOME_PAGE } from '@/lib/content/pages/home';
import type { Testimonial } from '@/lib/testimonials';
import { LongQuote } from './long-quote';
import { TestimonialsSlider } from './testimonials-slider';

export type TestimonialsContent = SectionValues<(typeof HOME_PAGE)['sections']['testimonials']>;

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0])
    .join('')
    .toUpperCase();
}

const FIVE = [1, 2, 3, 4, 5];

function Card({ t, alone }: { t: Testimonial; alone: boolean }) {
  // A photo fills the circle; a company's logo stands in for it, whole.
  const picture = t.photo ?? t.logo;
  const company = t.company_name;
  return (
    <li
      className={`flex shrink-0 basis-full snap-start ${
        alone ? 'max-w-2xl' : 'md:basis-[calc((100%-1.5rem)/2)] lg:basis-[calc((100%-3rem)/3)]'
      }`}
    >
      <figure className="surface-card flex w-full flex-col p-6 sm:p-7">
        <span
          aria-hidden
          className="font-display text-brand-200 h-8 text-[64px] leading-none font-extrabold"
        >
          “
        </span>
        <LongQuote text={t.quote} cite={t.company_url ?? undefined} />
        <figcaption className="mt-6 flex items-start gap-4 border-t border-[var(--border)] pt-5">
          {picture ? (
            <span className="relative size-14 shrink-0 overflow-hidden rounded-full border border-[var(--border)] bg-white">
              <Image
                src={picture.url}
                alt={picture.alt?.trim() || (t.photo ? t.person_name : `${company ?? ''} logo`)}
                fill
                sizes="56px"
                className={t.photo ? 'object-cover' : 'object-contain p-1.5'}
              />
            </span>
          ) : (
            <span
              aria-hidden
              className="bg-brand-50 text-brand-700 grid size-14 shrink-0 place-items-center rounded-full text-lg font-bold"
            >
              {initials(t.person_name)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-title-md text-title-md text-on-surface font-semibold break-words">
              {t.person_name}
            </p>
            {company ? (
              <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
                {t.photo && t.logo ? (
                  <Image
                    src={t.logo.url}
                    alt=""
                    width={20}
                    height={20}
                    className="size-5 shrink-0 rounded object-contain"
                  />
                ) : null}
                {t.company_url ? (
                  <a
                    href={t.company_url}
                    target="_blank"
                    rel="noopener"
                    className="text-brand-700 min-w-0 break-words hover:underline"
                  >
                    {company}
                  </a>
                ) : (
                  <span className="text-on-surface min-w-0 break-words">{company}</span>
                )}
              </p>
            ) : null}
            {t.company_does ? (
              <p className="text-secondary mt-0.5 text-sm break-words">{t.company_does}</p>
            ) : null}
            <p className="relative mt-2 flex" role="img" aria-label={`${t.rating} out of 5 stars`}>
              {FIVE.map((i) => (
                <Icon
                  key={i}
                  name="star_filled"
                  size={18}
                  className={i <= t.rating ? 'text-hero-star' : 'text-[#d9dee7]'}
                />
              ))}
            </p>
          </div>
        </figcaption>
      </figure>
    </li>
  );
}

/**
 * What companies we worked with say, from Admin → Testimonials. Not customer
 * reviews: those are about listed businesses or this website.
 *
 * No Review structured data: search engines ignore a site's markup of praise
 * for itself, so the words, names and links in the page carry the section.
 */
export function ClientTestimonials({
  content: c,
  items,
}: {
  content: TestimonialsContent;
  items: Testimonial[];
}) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="testimonials-heading" id="testimonials" className="py-16 lg:py-20">
      <div className="container-page">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <span className="font-label-sm text-label-sm text-primary-container font-semibold uppercase">
            {c.eyebrow}
          </span>
          <h2
            id="testimonials-heading"
            className="font-headline-lg text-headline-lg-mobile text-on-surface md:text-headline-lg mt-2"
          >
            {c.heading}
          </h2>
          {c.intro ? (
            <p className="font-body-md text-body-md text-on-surface-variant mt-2">{c.intro}</p>
          ) : null}
        </div>
        <TestimonialsSlider label={c.heading || 'Testimonials'}>
          {items.map((t) => (
            <Card key={t.id} t={t} alone={items.length === 1} />
          ))}
        </TestimonialsSlider>
      </div>
    </section>
  );
}
