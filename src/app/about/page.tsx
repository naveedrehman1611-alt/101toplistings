import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { findSection, getPageSections, getSettings } from '@/lib/queries';
import { getDirectoryStats, type DirectoryStats } from '@/lib/directory-stats';
import { statFigures, type StatFigure } from '@/lib/stat-boxes';
import { getTrustpilotUrl } from '@/lib/site-reviews';
import { Breadcrumbs } from '@/components/ui';
import { Icon, type IconName } from '@/components/icon';
import { CountUp } from '@/components/home/count-up';
import { TrustpilotWidget } from '@/components/trustpilot-widget';
import { HubCtaBand } from '@/components/services-hub/hub-cta-band';
import { InlineMarkdown } from '@/components/markdown';
import { HighlightedHeading } from '@/components/company/highlighted';
import { TeamSection } from '@/components/company/team';
import { ClientTestimonials } from '@/components/home/client-testimonials';
import { ProjectsSection } from '@/components/projects/project-card';
import { getProjects } from '@/lib/projects';
import { getTestimonials } from '@/lib/testimonials';
import { getPageContent } from '@/lib/content/get';
import { paragraphs, type LinkValue, type SectionValues } from '@/lib/content/schema';
import type { ABOUT_PAGE } from '@/lib/content/pages/company';
import { seoMetadata } from '@/lib/seo';
import { JsonLd } from '@/components/json-ld';
import { HeroPhoto } from '@/components/hero-image';
import { PageParts, openSitePage, siteTop } from '@/components/site-page';
import { moved } from '@/lib/moves';
import { getMoves } from '@/lib/site-settings';
import { founderPersonSchema } from '@/lib/founder';
import { identityLinks } from '@/lib/identity';
import { SITE_URL } from '@/lib/supabase';

export const revalidate = 3600;

const TITLE = 'About Us | Free Business Directory & SEO Services';
const DESCRIPTION =
  'RankYouSite is a free business directory and white-hat SEO agency. Add a free business listing and get found on Google, Maps and AI search worldwide.';
export async function generateMetadata(): Promise<Metadata> {
  return seoMetadata('/about', {
    title: TITLE,
    description: DESCRIPTION,
    openGraph: { title: TITLE, description: DESCRIPTION },
    twitter: { card: 'summary_large_image', title: TITLE },
  });
}

type Sections = (typeof ABOUT_PAGE)['sections'];
type Content = { [K in keyof Sections]: SectionValues<Sections[K]> };

/** The green band's quote button; the band's other copy is shared with the SEO pages. */
const QUOTE_HREF = '/contact?subject=seo%20services';

const button =
  'font-display inline-flex items-center justify-center gap-1.5 rounded-[7px] px-6 py-3 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2';
const primaryButton = `${button} bg-primary-container hover:bg-primary text-white focus-visible:outline-primary-container`;
const lightButton = `${button} text-on-surface hover:bg-ink-100 bg-white focus-visible:outline-white`;
const ghostDarkButton = `${button} border border-white/25 text-white hover:bg-white/10 focus-visible:outline-white`;
const outlineButton = `${button} border-border-subtle text-on-surface hover:bg-ink-50 border`;

const eyebrowLight =
  'font-label-sm text-label-sm text-primary-container inline-flex items-center gap-2.5 font-semibold tracking-[2px] uppercase';
const eyebrowDark =
  'text-hero-green-light inline-flex items-center gap-2.5 text-xs font-bold tracking-[2px] uppercase';
const sectionTitle =
  'font-display text-[length:clamp(26px,3.2vw,40px)] leading-[1.2] font-extrabold text-on-surface';

const LIGHT = 'text-primary-container';
const DARK = 'text-hero-green-light';

function EyebrowRule({ dark = false }: { dark?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`h-0.5 w-7 ${dark ? 'bg-hero-green-light' : 'bg-primary-container'}`}
    />
  );
}

const shown = (l: LinkValue) => Boolean(l.label && l.href);

/** A pair of buttons; either can be blanked in the editor, and the row goes with both. */
function ButtonRow({
  primary,
  secondary,
  primaryIcon,
  secondaryIcon,
  secondaryClass,
}: {
  primary: LinkValue;
  secondary: LinkValue;
  primaryIcon: IconName;
  secondaryIcon: IconName;
  secondaryClass: string;
}) {
  if (!shown(primary) && !shown(secondary)) return null;
  return (
    <div className="mt-8 flex flex-col gap-3 min-[420px]:flex-row min-[420px]:flex-wrap">
      {shown(primary) ? (
        <Link href={primary.href} className={primaryButton}>
          <Icon name={primaryIcon} size={18} />
          {primary.label}
        </Link>
      ) : null}
      {shown(secondary) ? (
        <Link href={secondary.href} className={secondaryClass}>
          <Icon name={secondaryIcon} size={18} />
          {secondary.label}
        </Link>
      ) : null}
    </div>
  );
}

export default async function AboutPage() {
  await openSitePage('/about');
  const [
    content,
    site,
    settings,
    home,
    sections,
    stats,
    trustpilot,
    projects,
    projectWords,
    testimonials,
  ] = await Promise.all([
    getPageContent('about'),
    getPageContent('site'),
    getSettings(),
    getPageContent('home'),
    getPageSections('about'),
    getDirectoryStats(),
    getTrustpilotUrl(),
    getProjects(),
    getPageContent('projects'),
    getTestimonials(),
  ]);
  // The homepage's own boxes, so one change in the admin changes both pages.
  const boxes = home.stats.visible ? statFigures(home.stats.boxes, { stats, trustpilot }) : [];
  // A header kept in Admin → Pages (the older page sections) is shown until the hero
  // is saved in Admin → Content; from then on the Content copy wins.
  const header = content.hero.edited ? undefined : findSection(sections, 'header');

  const url = moved('/about', await getMoves());

  return (
    <PageParts
      route="/about"
      hero={<Hero c={content.hero} heading={header?.heading} subheading={header?.subheading} />}
      parts={{
        positioning: content.positioning.visible ? (
          <Positioning c={content.positioning} stats={stats} boxes={boxes} />
        ) : null,
        story:
          content.story.visible || content.values.visible ? (
            <StoryAndValues story={content.story} values={content.values} />
          ) : null,
        founder:
          content.founder.visible && content.founder.name ? (
            <>
              <JsonLd
                data={{
                  '@context': 'https://schema.org',
                  '@type': 'AboutPage',
                  url: `${SITE_URL}${url}`,
                  about: { '@id': `${SITE_URL}/#organization` },
                  mainEntity: founderPersonSchema(
                    content.founder,
                    identityLinks(settings, site.profiles).person,
                    url,
                  ),
                }}
              />
              <Founder c={content.founder} />
            </>
          ) : null,
        team: content.team.visible ? <TeamSection c={content.team} /> : null,
        projects:
          content.projects.visible && projects.some((p) => p.on_about) ? (
            <ProjectsSection
              id="about-projects"
              heading={content.projects.heading}
              intro={content.projects.intro}
              projects={projects.filter((p) => p.on_about)}
              labels={projectWords.labels}
              more={content.projects.more}
            />
          ) : null,
        testimonials: content.testimonials.visible ? (
          <ClientTestimonials content={content.testimonials} items={testimonials} />
        ) : null,
        why: content.why.visible ? <Why c={content.why} /> : null,
        approach: content.approach.visible ? <Approach c={content.approach} /> : null,
        cta: content.cta.visible ? (
          <HubCtaBand
            heading={content.cta.heading}
            body={content.cta.body}
            primary={content.cta.primary}
            primaryIcon={content.cta.primary_icon}
            quoteHref={content.cta.quote.href || QUOTE_HREF}
            quoteLabel={content.cta.quote.label}
            quoteIcon={content.cta.quote_icon}
          />
        ) : null,
      }}
    />
  );
}

/**
 * Hero: intro and checklist left, 2×2 pillar cards right. A picture chosen in
 * the admin goes above it, behind it, or on the right with the cards under both.
 */
async function Hero({
  c,
  heading,
  subheading,
}: {
  c: Content['hero'];
  heading?: string | null;
  subheading?: string | null;
}) {
  const { trail, hero } = await siteTop('/about', [
    { label: 'Home', href: '/' },
    { label: 'About' },
  ]);
  const behind = hero?.place === 'behind';
  const beside = hero?.place === 'right';
  const pillars = c.pillars.length ? (
    <ul className={`grid gap-4 sm:grid-cols-2 ${beside ? 'mt-12 lg:grid-cols-4' : ''}`}>
      {c.pillars.map((p, i) => (
        <li
          key={i}
          className="border-border-subtle rounded-card shadow-card hover:shadow-card-hover border bg-white p-6 transition-shadow"
        >
          <span className="bg-surface-container text-primary-container inline-flex size-12 items-center justify-center rounded-2xl">
            <Icon name={p.icon} size={24} />
          </span>
          <h2 className="font-display text-on-surface mt-4 text-lg font-extrabold">{p.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            <InlineMarkdown text={p.body} />
          </p>
        </li>
      ))}
    </ul>
  ) : null;
  const section = (
    <section
      className={`relative isolate overflow-hidden pt-10 pb-16 lg:pb-24 ${behind ? 'bg-hero-navy' : 'bg-white'}`}
    >
      {behind ? (
        <>
          <HeroPhoto hero={hero} className="absolute inset-0 -z-20 size-full object-cover" />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-[#03122a]"
            style={{ opacity: hero.dark / 100 }}
          />
        </>
      ) : null}
      <div className="container-page">
        {trail.length ? (
          <div
            className={
              behind ? '[--color-on-surface:#fff] [--color-secondary:rgb(255_255_255/0.75)]' : ''
            }
          >
            <Breadcrumbs trail={trail} />
          </div>
        ) : null}
        <div className="mt-6 grid items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
          <div>
            {c.eyebrow ? (
              <p className={behind ? eyebrowDark : eyebrowLight}>
                <EyebrowRule dark={behind} />
                {c.eyebrow}
              </p>
            ) : null}
            <h1
              className={`font-display mt-4 text-[length:clamp(32px,4.4vw,52px)] leading-[1.12] font-extrabold ${behind ? 'text-white' : 'text-on-surface'}`}
            >
              {heading || <HighlightedHeading c={c} className={behind ? DARK : LIGHT} />}
            </h1>
            <p
              className={`mt-5 text-base leading-[1.75] ${behind ? 'text-white/85' : 'text-[var(--text-muted)]'}`}
            >
              <InlineMarkdown
                text={subheading || c.intro}
                linkClassName={behind ? 'text-white underline hover:no-underline' : undefined}
              />
            </p>
            {c.points.length ? (
              <ul className="mt-6 space-y-3">
                {c.points.map((point, i) => (
                  <li
                    key={i}
                    className={`flex items-start gap-3 text-[15px] ${behind ? 'text-white' : 'text-on-surface'}`}
                  >
                    <Icon
                      name="check_circle"
                      size={20}
                      className={`mt-0.5 shrink-0 ${behind ? 'text-hero-green-light' : 'text-primary-container'}`}
                    />
                    {point.text}
                  </li>
                ))}
              </ul>
            ) : null}
            <ButtonRow
              primary={c.primary}
              secondary={c.secondary}
              primaryIcon={c.primary_icon}
              secondaryIcon={c.secondary_icon}
              secondaryClass={behind ? ghostDarkButton : outlineButton}
            />
          </div>
          {beside ? (
            <HeroPhoto
              hero={hero}
              className="border-border-subtle aspect-[4/3] h-auto w-full rounded-xl border object-cover"
            />
          ) : (
            pillars
          )}
        </div>
        {beside ? pillars : null}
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

/** Navy band: positioning statement left, headline card and live stats right. */
function Positioning({
  c,
  stats,
  boxes,
}: {
  c: Content['positioning'];
  stats: DirectoryStats;
  /** The homepage's stats boxes; its star rating is not repeated here. */
  boxes: StatFigure[];
}) {
  // A count that failed is left out rather than shown as 0.
  const categories = [
    { value: stats.categoriesWithListings, label: c.stat_categories_with_listings },
    { value: stats.categoriesAvailable, label: c.stat_categories_available },
  ];
  const statTiles = [
    ...boxes.flatMap((b) => (b.kind === 'figure' ? [{ value: b.value, label: b.label }] : [])),
    ...categories.flatMap(({ value, label }) =>
      value && label ? [{ value: { to: value, format: 'compact' as const }, label }] : [],
    ),
  ];
  const trustpilot = boxes.find((b) => b.kind === 'trustpilot');

  return (
    <section
      aria-labelledby="about-trusted"
      className="bg-hero-navy relative isolate overflow-hidden py-20 lg:py-[100px]"
    >
      <div
        aria-hidden="true"
        className="bg-hero-green-light pointer-events-none absolute -top-20 -right-20 -z-10 size-[400px] rounded-full opacity-10 blur-[80px]"
      />
      <div className="container-page grid items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
        <div>
          {c.eyebrow ? (
            <p className={eyebrowDark}>
              <EyebrowRule dark />
              {c.eyebrow}
            </p>
          ) : null}
          <h2
            id="about-trusted"
            className="font-display mt-4 text-[length:clamp(28px,3.6vw,44px)] leading-[1.15] font-extrabold text-white"
          >
            <HighlightedHeading c={c} className={DARK} />
            {c.heading_line2 ? <span className="mt-2 block">{c.heading_line2}</span> : null}
          </h2>
          {paragraphs(c.body).map((p, i) => (
            <p
              key={i}
              className={`${i === 0 ? 'mt-5' : 'mt-4'} text-base leading-[1.75] text-white/70`}
            >
              <InlineMarkdown text={p} linkClassName="text-white underline hover:no-underline" />
            </p>
          ))}
          <ButtonRow
            primary={c.primary}
            secondary={c.secondary}
            primaryIcon={c.primary_icon}
            secondaryIcon={c.secondary_icon}
            secondaryClass={ghostDarkButton}
          />
        </div>
        <div>
          {c.card_title || c.card_text ? (
            <div className="bg-primary-container rounded-card p-7 text-white">
              {c.card_title ? (
                <p className="font-display text-[44px] leading-none font-extrabold">
                  {c.card_title}
                </p>
              ) : null}
              {c.card_text ? (
                <p className="mt-3 text-sm font-medium text-white">{c.card_text}</p>
              ) : null}
            </div>
          ) : null}
          {statTiles.length > 0 ? (
            <dl className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-3">
              {statTiles.map((s, i) => (
                <div key={i} className="rounded-[10px] border border-white/10 bg-white/5 p-5">
                  <dt className="sr-only">{s.label}</dt>
                  <dd className="font-display text-hero-green-light text-[28px] font-extrabold">
                    {typeof s.value === 'string' ? s.value : <CountUp {...s.value} />}
                  </dd>
                  <dd aria-hidden="true" className="mt-1 text-xs leading-snug text-white/60">
                    {s.label}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          {trustpilot ? (
            <TrustpilotWidget
              href={trustpilot.href}
              label={trustpilot.label}
              className="mt-4 max-w-72 rounded-[10px] bg-white"
            />
          ) : null}
          {c.badges.length ? (
            <ul className="mt-4 flex flex-wrap gap-2">
              {c.badges.map((b, i) => (
                <li
                  key={i}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/80"
                >
                  <Icon name="check_circle" size={14} className="text-hero-green-light" />
                  {b.text}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** Story with first-90-days timeline left, values list right. */
/** The founder: photo (or initials),  name, role, experience badge, bio and profile link. */
function Founder({ c }: { c: Content['founder'] }) {
  const initials = c.name
    .split(/\s+/)
    .filter((w) => /^[A-Z]/.test(w))
    .map((w) => w[0])
    .slice(0, 2)
    .join('');
  const profile = /^https?:\/\//.test(c.profile_url.trim()) ? c.profile_url.trim() : '';
  return (
    <section aria-labelledby="about-founder" className="bg-ink-50 py-20 lg:py-[100px]">
      <div className="container-page grid items-start gap-10 lg:grid-cols-[280px_1fr]">
        <div className="border-border-subtle rounded-[16px] border bg-white p-8 text-center">
          {c.photo.src ? (
            <Image
              src={c.photo.src}
              alt={c.photo.alt}
              width={224}
              height={224}
              sizes="112px"
              className="bg-hero-navy mx-auto size-28 rounded-full object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="bg-hero-navy font-display mx-auto grid size-28 place-items-center rounded-full text-3xl font-extrabold text-white"
            >
              {initials}
            </span>
          )}
          <p className="font-display text-on-surface mt-5 text-lg font-extrabold">{c.name}</p>
          {c.role ? <p className="mt-1 text-sm text-[var(--text-muted)]">{c.role}</p> : null}
          {c.experience ? (
            <p className="bg-primary-container/10 text-primary-container mt-4 inline-flex rounded-full px-3 py-1 text-xs font-bold">
              {c.experience}
            </p>
          ) : null}
        </div>
        <div>
          {c.eyebrow ? (
            <p className={eyebrowLight}>
              <EyebrowRule />
              {c.eyebrow}
            </p>
          ) : null}
          <h2 id="about-founder" className={`${sectionTitle} mt-4`}>
            {c.name}
          </h2>
          <div className="mt-5 space-y-4 text-[15px] leading-[1.8] text-[var(--text-muted)]">
            {paragraphs(c.bio).map((p, i) => (
              <p key={i}>
                <InlineMarkdown
                  text={p}
                  linkClassName="text-primary-container font-semibold hover:underline"
                />
              </p>
            ))}
          </div>
          {profile ? (
            <a
              href={profile}
              target="_blank"
              rel="noopener noreferrer me"
              className={`${outlineButton} mt-8`}
            >
              <Icon name="north_east" size={18} />
              View profile
            </a>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function StoryAndValues({ story, values }: { story: Content['story']; values: Content['values'] }) {
  return (
    <section
      aria-labelledby={story.visible ? 'about-story' : undefined}
      className="bg-white py-20 lg:py-[100px]"
    >
      <div className="container-page grid gap-14 lg:grid-cols-2">
        {story.visible ? (
          <div>
            {story.eyebrow ? (
              <p className={eyebrowLight}>
                <EyebrowRule />
                {story.eyebrow}
              </p>
            ) : null}
            <h2 id="about-story" className={`${sectionTitle} mt-4`}>
              <HighlightedHeading c={story} className={LIGHT} />
            </h2>
            <div className="mt-5 space-y-4 text-[15px] leading-[1.8] text-[var(--text-muted)]">
              {paragraphs(story.body).map((p, i) => (
                <p key={i}>
                  <InlineMarkdown
                    text={p}
                    linkClassName="text-primary-container font-semibold hover:underline"
                  />
                </p>
              ))}
            </div>
            {story.timeline_heading ? (
              <h3 className="font-display text-on-surface mt-10 text-lg font-extrabold">
                {story.timeline_heading}
              </h3>
            ) : null}
            {story.steps.length ? (
              <ol className="border-border-subtle mt-5 overflow-hidden rounded-[12px] border">
                {story.steps.map((s, i) => (
                  <li
                    key={i}
                    className="border-border-subtle grid grid-cols-[108px_1fr] border-b last:border-b-0 sm:grid-cols-[120px_1fr]"
                  >
                    <span className="bg-hero-navy font-display flex items-start px-4 py-4 text-xs font-extrabold text-white">
                      {s.when}
                    </span>
                    <div className="px-4 py-4">
                      <p className="text-on-surface text-sm font-bold">{s.title}</p>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--text-muted)]">
                        <InlineMarkdown text={s.body} />
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : null}
          </div>
        ) : null}
        {values.visible ? (
          <div>
            <h2 className="font-display text-on-surface text-2xl font-extrabold">
              {values.heading}
            </h2>
            {values.intro ? (
              <p className="mt-3 text-[15px] leading-relaxed text-[var(--text-muted)]">
                <InlineMarkdown text={values.intro} />
              </p>
            ) : null}
            <ul className="mt-6 space-y-4">
              {values.items.map((v, i) => (
                <li
                  key={i}
                  className="border-border-subtle rounded-card flex gap-4 border bg-white p-5"
                >
                  <span className="bg-surface-container text-primary-container inline-flex size-11 shrink-0 items-center justify-center rounded-xl">
                    <Icon name={v.icon} size={22} />
                  </span>
                  <div>
                    <h3 className="text-on-surface text-[15px] font-bold">{v.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--text-muted)]">
                      <InlineMarkdown text={v.body} />
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** Why choose us: rounded navy panel. */
function Why({ c }: { c: Content['why'] }) {
  return (
    <section aria-labelledby="about-why" className="bg-surface-bg py-20 lg:py-[100px]">
      <div className="container-page">
        <div className="bg-hero-navy grid gap-10 rounded-3xl p-8 sm:p-12 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          <div>
            {c.eyebrow ? (
              <p className={eyebrowDark}>
                <EyebrowRule dark />
                {c.eyebrow}
              </p>
            ) : null}
            <h2
              id="about-why"
              className="font-display mt-4 text-[length:clamp(26px,3.2vw,38px)] leading-[1.2] font-extrabold text-white"
            >
              <HighlightedHeading c={c} className={DARK} />
            </h2>
            {c.body ? (
              <p className="mt-5 text-[15px] leading-[1.75] text-white/70">
                <InlineMarkdown
                  text={c.body}
                  linkClassName="text-white underline hover:no-underline"
                />
              </p>
            ) : null}
            <ButtonRow
              primary={c.primary}
              secondary={c.secondary}
              primaryIcon={c.primary_icon}
              secondaryIcon={c.secondary_icon}
              secondaryClass={lightButton}
            />
          </div>
          <ul className="space-y-4">
            {c.reasons.map((r, i) => (
              <li
                key={i}
                className="flex gap-4 rounded-[12px] border border-white/10 bg-white/5 p-5"
              >
                <span className="bg-hero-green-light/15 text-hero-green-light inline-flex size-10 shrink-0 items-center justify-center rounded-lg">
                  <Icon name={r.icon} size={20} />
                </span>
                <div>
                  <h3 className="text-[15px] font-bold text-white">{r.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-white/65">
                    <InlineMarkdown
                      text={r.body}
                      linkClassName="text-white underline hover:no-underline"
                    />
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/** Principle grid; first and last cards are navy for rhythm. */
function Approach({ c }: { c: Content['approach'] }) {
  return (
    <section aria-labelledby="about-approach" className="bg-white py-20 lg:py-[100px]">
      <div className="container-page">
        <div className="mx-auto max-w-2xl text-center">
          <h2 id="about-approach" className={sectionTitle}>
            <HighlightedHeading c={c} className={LIGHT} />
            {c.heading_line2 ? <span className="block">{c.heading_line2}</span> : null}
          </h2>
          {c.intro ? (
            <p className="mt-4 text-[15px] leading-relaxed text-[var(--text-muted)]">
              <InlineMarkdown text={c.intro} />
            </p>
          ) : null}
        </div>
        <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {c.principles.map((p, i) => {
            const dark = i === 0 || i === c.principles.length - 1;
            return (
              <li
                key={i}
                className={`rounded-card p-7 ${
                  dark
                    ? 'bg-hero-navy text-white'
                    : 'border-border-subtle shadow-card border bg-white'
                }`}
              >
                <p
                  className={`text-xs font-bold tracking-[2px] uppercase ${
                    dark ? 'text-hero-green-light' : 'text-primary-container'
                  }`}
                >
                  {c.number_label} {String(i + 1).padStart(2, '0')}
                </p>
                <Icon
                  name={p.icon}
                  size={28}
                  className={`mt-5 ${dark ? 'text-hero-green-light' : 'text-primary-container'}`}
                />
                <h3
                  className={`font-display mt-4 text-lg font-extrabold ${
                    dark ? 'text-white' : 'text-on-surface'
                  }`}
                >
                  {p.title}
                </h3>
                <p
                  className={`mt-2 text-sm leading-relaxed ${
                    dark ? 'text-white/70' : 'text-[var(--text-muted)]'
                  }`}
                >
                  <InlineMarkdown
                    text={p.body}
                    linkClassName={dark ? 'text-white underline hover:no-underline' : undefined}
                  />
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
