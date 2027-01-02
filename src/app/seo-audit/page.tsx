import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/icon';
import { ActionForm, SubmitButton } from '@/components/action-form';
import { PageParts, SiteHero, openSitePage } from '@/components/site-page';
import { InlineMarkdown } from '@/components/markdown';
import { getPageContent } from '@/lib/content/get';
import { LIVE_TOOLS, toolHref } from '@/lib/free-tools';
import { shownTools } from '@/lib/shown-pages';
import { getMoves } from '@/lib/site-settings';
import { submitContact, type FormState } from '@/lib/public-actions';
import { seoMetadata } from '@/lib/seo';

export const revalidate = 3600;

const TITLE = 'SEO Audit | Find & Fix Website SEO Issues';
const DESCRIPTION =
  'Check technical, on-page, content, internal linking, and authority issues with a practical SEO audit built for growth.';

export async function generateMetadata(): Promise<Metadata> {
  return seoMetadata('/seo-audit', {
    title: TITLE,
    description: DESCRIPTION,
    openGraph: { title: TITLE, description: DESCRIPTION },
    twitter: { card: 'summary_large_image', title: TITLE },
  });
}

// The live free tools that cover speed, mobile, meta tags, robots, schema and keywords.
const QUICK_CHECKS = [
  'website-speed-test',
  'mobile-friendly-test',
  'meta-tag-generator',
  'robots-txt-generator',
  'schema-markup-generator',
  'keyword-density-checker',
];
const QUICK_TOOLS = QUICK_CHECKS.flatMap((slug) => LIVE_TOOLS.find((t) => t.slug === slug) ?? []);

const FIELD =
  'block w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-sm outline-hidden transition-colors hover:border-brand-300 focus:border-primary-container focus:bg-[var(--surface)] focus:ring-4 focus:ring-primary-container/20';

/** Folds the website URL into the message, then hands off to the contact action. */
async function submitAudit(prev: FormState, fd: FormData): Promise<FormState> {
  'use server';
  const site = String(fd.get('site_url') ?? '').trim();
  const message = String(fd.get('message') ?? '').trim();
  fd.set('subject', 'SEO services');
  fd.set('message', `SEO audit request\nWebsite: ${site || 'not given'}\n\n${message}`);
  fd.delete('site_url');
  fd.set('source', 'audit');
  return submitContact(prev, fd);
}

export default async function SeoAuditPage() {
  const trail = [{ label: 'Home', href: '/' }, { label: 'SEO audit' }];
  await openSitePage('/seo-audit');
  const { hero, quick_check: quick, covers, form } = await getPageContent('seo_audit');
  const quickTools = shownTools(QUICK_TOOLS, await getMoves());

  return (
    <PageParts
      route="/seo-audit"
      hero={
        <SiteHero
          route="/seo-audit"
          trail={trail}
          eyebrow={hero.eyebrow}
          heading={
            <>
              {hero.heading_start ? `${hero.heading_start} ` : null}
              {hero.heading_highlight ? (
                <span className="text-hero-green-light">{hero.heading_highlight}</span>
              ) : null}
              {hero.heading_end ? ` ${hero.heading_end}` : null}
            </>
          }
          subheading={hero.intro}
          stats={[
            ...(quick.visible ? [{ value: quickTools.length, label: hero.stat_checks }] : []),
            ...(covers.visible && covers.cards.length > 0
              ? [{ value: covers.cards.length, label: hero.stat_areas }]
              : []),
          ]}
        >
          <div className="flex flex-wrap gap-3">
            <a
              href={hero.primary.href}
              className="bg-primary-container text-on-primary hover:bg-primary inline-flex items-center gap-2 rounded-xl px-6 py-3.5 font-semibold shadow-md transition-colors focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-hidden"
            >
              <Icon name={hero.primary_icon} size={20} />
              {hero.primary.label}
            </a>
            <a
              href={hero.secondary.href}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-6 py-3.5 font-semibold text-white transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-hidden"
            >
              <Icon name={hero.secondary_icon} size={20} />
              {hero.secondary.label}
            </a>
          </div>
        </SiteHero>
      }
      bands={[
        { parts: ['quick_check', 'covers', 'form'], className: 'container-page space-y-16 py-12' },
      ]}
      parts={{
        quick_check: quick.visible ? (
          <>
            <h2 id="quick-check" className="font-headline-md text-headline-md scroll-mt-24">
              {quick.heading}
            </h2>
            {quick.intro ? (
              <p className="mt-2 max-w-3xl text-[var(--text-muted)]">
                <InlineMarkdown text={quick.intro} />
              </p>
            ) : null}
            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {quickTools.map((t) => (
                <Link
                  key={t.slug}
                  href={toolHref(t)}
                  className="surface-card hover:border-primary-container flex flex-col p-6 transition-colors"
                >
                  <div className="bg-surface-container-low text-primary-container mb-4 flex h-12 w-12 items-center justify-center rounded-xl">
                    <Icon name={t.icon} size={26} />
                  </div>
                  <h3 className="font-title-md text-title-md">{t.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                    {t.summary}
                  </p>
                </Link>
              ))}
            </div>
          </>
        ) : null,
        covers: covers.visible ? (
          <>
            <h2 className="font-headline-md text-headline-md">{covers.heading}</h2>
            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {covers.cards.map((c, i) => (
                <div key={`${i}-${c.title}`} className="surface-card flex flex-col p-6">
                  <div className="bg-surface-container-low text-primary-container mb-4 flex h-12 w-12 items-center justify-center rounded-xl">
                    <Icon name={c.icon} size={26} />
                  </div>
                  <h3 className="font-title-md text-title-md">{c.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                    <InlineMarkdown text={c.body} />
                  </p>
                </div>
              ))}
            </div>
          </>
        ) : null,
        form: form.visible ? (
          <section
            id="full-audit"
            aria-labelledby="full-audit-heading"
            className="surface-card max-w-3xl scroll-mt-24 p-6 shadow-sm sm:p-10"
          >
            <h2 id="full-audit-heading" className="font-headline-sm text-headline-sm">
              {form.heading}
            </h2>
            {form.intro ? (
              <p className="mt-2 text-sm text-[var(--text-muted)]">
                <InlineMarkdown text={form.intro} />
              </p>
            ) : null}
            <ActionForm action={submitAudit} className="mt-6 space-y-5">
              <input type="hidden" name="subject" value="SEO services" />
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="audit-name" className="mb-1.5 block text-sm font-medium">
                    {form.name_label}
                  </label>
                  <input
                    id="audit-name"
                    name="name"
                    required
                    maxLength={120}
                    autoComplete="name"
                    className={FIELD}
                  />
                </div>
                <div>
                  <label htmlFor="audit-email" className="mb-1.5 block text-sm font-medium">
                    {form.email_label}
                  </label>
                  <input
                    id="audit-email"
                    name="email"
                    type="email"
                    required
                    maxLength={200}
                    autoComplete="email"
                    className={FIELD}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="audit-site" className="mb-1.5 block text-sm font-medium">
                  {form.site_label}
                </label>
                <input
                  id="audit-site"
                  name="site_url"
                  type="url"
                  required
                  maxLength={300}
                  placeholder={form.site_placeholder}
                  className={FIELD}
                />
              </div>
              <div>
                <label htmlFor="audit-message" className="mb-1.5 block text-sm font-medium">
                  {form.message_label}
                </label>
                <textarea
                  id="audit-message"
                  name="message"
                  required
                  rows={5}
                  maxLength={4000}
                  className={`${FIELD} resize-y`}
                />
              </div>
              <SubmitButton className="bg-primary-container font-label-md text-label-md text-on-primary hover:bg-primary focus-visible:ring-primary-container inline-flex h-12 items-center justify-center gap-2 rounded-xl px-7 shadow-xs transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden">
                {form.submit}
                <Icon name={form.submit_icon} size={18} />
              </SubmitButton>
            </ActionForm>
          </section>
        ) : null,
      }}
    />
  );
}
