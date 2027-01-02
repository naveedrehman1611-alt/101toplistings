import type { ReactNode } from 'react';
import Link from 'next/link';
import { HeroPhoto, type Hero } from '@/components/hero-image';
import { Icon } from '@/components/icon';
import { InlineMarkdown } from '@/components/markdown';

export type HeroStat = { value: ReactNode; label: string };

const BADGE =
  'border-hero-green-light text-hero-green-light inline-block rounded-full border px-3.5 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

/**
 * Full-bleed navy hero shared by every public page: breadcrumb, eyebrow, h1,
 * intro and optional extras (buttons, a search box, post meta) on the left, a
 * column of stat tiles on the right (a row below lg). Stats are optional; pass
 * only real figures. The shared Breadcrumbs is styled for light surfaces, so
 * the trail here is a light-on-navy copy of it. `hero` is a picture chosen in
 * the admin: behind the text, beside it in place of the tiles, or above it.
 */
export function PageHero({
  trail,
  eyebrow,
  badge,
  heading,
  subheading,
  stats,
  aside,
  hero,
  children,
}: {
  trail: { label: string; href?: string }[];
  eyebrow?: string;
  /** A pill in place of the eyebrow, such as a post's category. */
  badge?: { label: string; href?: string };
  heading: ReactNode;
  subheading?: ReactNode;
  stats?: HeroStat[];
  /** A box on the right in place of the stat tiles. */
  aside?: ReactNode;
  hero?: Hero | null;
  children?: ReactNode;
}) {
  const section = (
    <section
      className={`bg-hero-navy relative isolate overflow-hidden pt-12 pb-14 sm:pt-[72px] sm:pb-20 ${
        hero?.place === 'behind' ? 'sm:min-h-[360px]' : ''
      }`}
    >
      {hero?.place === 'behind' ? (
        <>
          <HeroPhoto hero={hero} className="absolute inset-0 -z-20 size-full object-cover" />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-[#03122a]"
            style={{ opacity: hero.dark / 100 }}
          />
        </>
      ) : (
        /* Soft green glow, top right. A blurred flat fill, not a gradient. */
        <div
          aria-hidden="true"
          className="bg-hero-green-light pointer-events-none absolute -top-20 -right-20 -z-10 size-[400px] rounded-full opacity-10 blur-[80px]"
        />
      )}
      <div className="container-page grid items-center gap-10 lg:grid-cols-[1fr_auto]">
        <div>
          {trail.length > 0 ? (
            <nav aria-label="Breadcrumb" className="font-body-sm text-body-sm mb-6 text-white/70">
              <ol className="flex flex-wrap items-center gap-1.5">
                {trail.map((c, i) => (
                  <li key={`${c.label}-${i}`} className="flex items-center gap-1.5">
                    {c.href ? (
                      <Link
                        href={c.href}
                        className="rounded-sm transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                      >
                        {c.label}
                      </Link>
                    ) : (
                      <span aria-current="page" className="text-white">
                        {c.label}
                      </span>
                    )}
                    {i < trail.length - 1 ? (
                      <Icon name="chevron_right" size={16} className="text-white/50" />
                    ) : null}
                  </li>
                ))}
              </ol>
            </nav>
          ) : null}
          {badge ? (
            <p className="mb-4 text-xs font-bold tracking-wider uppercase">
              {badge.href ? (
                <Link href={badge.href} className={`${BADGE} hover:bg-white/10`}>
                  {badge.label}
                </Link>
              ) : (
                <span className={BADGE}>{badge.label}</span>
              )}
            </p>
          ) : eyebrow ? (
            <p className="text-hero-green-light mb-4 inline-flex items-center gap-2.5 text-xs font-bold tracking-[2px] uppercase">
              <span aria-hidden="true" className="bg-hero-green-light h-0.5 w-7" />
              {eyebrow}
            </p>
          ) : null}
          <h1 className="font-display text-[length:clamp(30px,4vw,50px)] leading-[1.15] font-extrabold tracking-tight text-balance text-white">
            {heading}
          </h1>
          {subheading ? (
            <p
              className={`mt-5 max-w-[580px] text-base leading-[1.75] ${
                hero?.place === 'behind' ? 'text-white/85' : 'text-white/60'
              }`}
            >
              {typeof subheading === 'string' ? (
                <InlineMarkdown
                  text={subheading}
                  linkClassName="text-hero-green-light hover:underline"
                />
              ) : (
                subheading
              )}
            </p>
          ) : null}
          {children ? <div className="mt-6">{children}</div> : null}
        </div>
        {hero?.place === 'right' ? (
          <HeroPhoto
            hero={hero}
            className="aspect-[4/3] h-auto w-full rounded-xl border border-white/20 object-cover lg:w-[min(42vw,520px)]"
          />
        ) : aside ? (
          aside
        ) : stats?.length ? (
          <dl className="grid grid-cols-3 gap-3 lg:grid-cols-1">
            {stats.map((s) => (
              <div
                key={s.label}
                className="flex flex-col-reverse items-center justify-center rounded-[10px] border border-white/10 bg-white/5 px-3 py-4 text-center sm:px-[22px] lg:min-w-[140px]"
              >
                {/* white/60: white/45 on navy is about 4.2:1, under AA for 12px text. */}
                <dt className="mt-1 text-xs leading-snug text-white/60">{s.label}</dt>
                <dd className="font-display text-hero-green-light text-[28px] leading-none font-extrabold">
                  {s.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </section>
  );
  if (hero?.place !== 'above') return section;
  return (
    <>
      <HeroPhoto hero={hero} className="h-[200px] w-full object-cover sm:h-[320px] lg:h-[400px]" />
      {section}
    </>
  );
}
