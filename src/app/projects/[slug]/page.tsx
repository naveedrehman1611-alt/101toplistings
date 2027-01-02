import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Image from 'next/image';
import { Icon } from '@/components/icon';
import { JsonLd, breadcrumbSchema } from '@/components/json-ld';
import { PageHero } from '@/components/page-hero';
import { ProjectTags, ProjectsSection } from '@/components/projects/project-card';
import { ProjectCta } from '@/components/projects/project-cta';
import { HUB_BUTTON } from '@/components/services-hub/hub-cta-band';
import { getPageContent } from '@/lib/content/get';
import { lines, paragraphs } from '@/lib/content/schema';
import { getProjects, type Project } from '@/lib/projects';
import { redirectOrNotFound, redirectToLowercase } from '@/lib/redirects';
import { pageMetadata } from '@/lib/seo';
import { SITE_URL } from '@/lib/supabase';

export const revalidate = 3600;

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return (await getProjects()).map((p) => ({ slug: p.slug }));
}

const find = async (slug: string) => (await getProjects()).find((p) => p.slug === slug);

/** "Mr. Medico: Web Development & SEO Project" unless the editor wrote a title. */
function titleOf(p: Project): string {
  const kind = [p.on_web && 'Website', p.on_seo && 'SEO'].filter(Boolean).join(' & ');
  return p.seo_title ?? `${p.name}: ${kind ? `${kind} ` : ''}Project`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await find((await params).slug);
  if (!p) return { title: 'Not found' };
  return pageMetadata(`/projects/${p.slug}`, {
    title: titleOf(p),
    description: p.seo_description ?? p.summary,
    ...(p.cover
      ? {
          openGraph: {
            images: [
              { url: p.cover.src, width: p.cover.width, height: p.cover.height, alt: p.cover.alt },
            ],
          },
        }
      : {}),
  });
}

function Part({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <h2 className="font-display text-on-surface text-[length:clamp(24px,2.6vw,32px)] leading-tight font-extrabold">
        {heading}
      </h2>
      <div className="mt-4 space-y-4 text-[15px] leading-[1.8] wrap-break-word text-[var(--text-muted)]">
        {children}
      </div>
    </div>
  );
}

function Points({ intro, text }: { intro?: string; text: string }) {
  return (
    <>
      {intro ? <p>{intro}</p> : null}
      <ul className="space-y-2.5">
        {lines(text).map((point, i) => (
          <li key={i} className="flex items-start gap-2.5">
            <Icon name="check_circle" size={19} className="text-primary-container mt-1 shrink-0" />
            <span className="min-w-0">{point}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** One or two parts side by side; the band is left out when every part is empty. */
function Band({ parts, className }: { parts: (ReactNode | null)[]; className: string }) {
  const shown = parts.filter(Boolean);
  if (shown.length === 0) return null;
  return (
    <div className={`py-14 lg:py-16 ${className}`}>
      <div
        className={`container-page grid gap-10 ${shown.length > 1 ? 'md:grid-cols-2' : 'max-w-4xl'}`}
      >
        {shown.map((part, i) => (
          <div key={i} className="min-w-0">
            {part}
          </div>
        ))}
      </div>
    </div>
  );
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const [all, c] = await Promise.all([getProjects(), getPageContent('projects')]);
  const p = all.find((x) => x.slug === slug);
  if (!p) {
    await redirectToLowercase('/projects', slug, find);
    return redirectOrNotFound(`/projects/${encodeURIComponent(slug)}`);
  }
  const l = c.labels;
  const path = `/projects/${p.slug}`;
  const trail = [
    { label: 'Home', href: '/' },
    { label: 'Projects', href: '/projects' },
    { label: p.name },
  ];
  const others = all.filter((x) => x.slug !== p.slug).slice(0, 3);
  const t = p.testimonial;

  return (
    <>
      <JsonLd data={breadcrumbSchema(trail, path)} />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'CreativeWork',
          name: p.name,
          url: `${SITE_URL}${path}`,
          ...(p.summary ? { description: p.summary } : {}),
          ...(p.cover ? { image: p.cover.src } : {}),
          creator: { '@id': `${SITE_URL}/#organization` },
          dateModified: p.updated_at,
        }}
      />
      <PageHero
        trail={trail}
        heading={p.name}
        subheading={p.summary}
        aside={
          p.cover ? (
            <Image
              src={p.cover.src}
              alt={p.cover.alt}
              width={p.cover.width}
              height={p.cover.height}
              sizes="(min-width: 1024px) 560px, 100vw"
              priority
              className="h-auto w-full rounded-xl border border-white/20 lg:w-[min(46vw,560px)]"
            />
          ) : undefined
        }
      >
        <ProjectTags project={p} labels={l} />
        {p.website_url && l.visit ? (
          <a
            href={p.website_url}
            target="_blank"
            rel="noopener"
            aria-label={`${l.visit} (opens in a new tab)`}
            className={`${HUB_BUTTON} bg-primary-container hover:bg-primary mt-6 text-white`}
          >
            {l.visit}
            <Icon name="north_east" size={16} />
          </a>
        ) : null}
      </PageHero>

      <Band
        className="bg-white"
        parts={[
          p.client_text ? (
            <Part key="client" heading={l.client}>
              {paragraphs(p.client_text).map((x, i) => (
                <p key={i}>{x}</p>
              ))}
            </Part>
          ) : null,
          p.need_text ? (
            <Part key="need" heading={l.need}>
              {paragraphs(p.need_text).map((x, i) => (
                <p key={i}>{x}</p>
              ))}
            </Part>
          ) : null,
        ]}
      />
      <Band
        className="bg-hero-strip"
        parts={[
          p.web_points ? (
            <Part key="web" heading={l.web}>
              <Points intro={p.web_line} text={p.web_points} />
            </Part>
          ) : null,
          p.seo_points ? (
            <Part key="seo" heading={l.seo}>
              <Points intro={p.seo_line} text={p.seo_points} />
            </Part>
          ) : null,
        ]}
      />
      <Band
        className="bg-white"
        parts={[
          p.results ? (
            <Part key="results" heading={l.results}>
              <Points text={p.results} />
            </Part>
          ) : null,
          t ? (
            <Part key="said" heading={l.testimonial}>
              <blockquote
                cite={t.company_url ?? undefined}
                className="border-primary-container text-on-surface border-l-4 pl-5 text-lg leading-relaxed whitespace-pre-line"
              >
                “{t.quote}”
              </blockquote>
              <p className="text-on-surface font-semibold">
                {[t.person_name, t.company_name].filter(Boolean).join(', ')}
              </p>
            </Part>
          ) : null,
        ]}
      />

      {p.gallery.length ? (
        <section aria-labelledby="project-pictures" className="bg-white pb-14 lg:pb-16">
          <div className="container-page">
            <h2
              id="project-pictures"
              className="font-display text-on-surface pt-14 text-[length:clamp(24px,2.6vw,32px)] leading-tight font-extrabold"
            >
              {l.gallery}
            </h2>
            <ul className={`mt-6 grid gap-6 ${p.gallery.length > 1 ? 'md:grid-cols-2' : ''}`}>
              {p.gallery.map((g) => (
                <li key={g.src}>
                  <Image
                    src={g.src}
                    alt={g.alt}
                    width={g.width}
                    height={g.height}
                    sizes={
                      p.gallery.length > 1
                        ? '(min-width: 768px) 50vw, 100vw'
                        : '(min-width: 1280px) 1200px, 100vw'
                    }
                    className="h-auto w-full rounded-xl border border-[var(--border)]"
                  />
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <ProjectsSection
        id="more-projects"
        heading={l.more || 'More projects'}
        projects={others}
        labels={l}
      />
      {c.cta.visible ? <ProjectCta c={c.cta} /> : null}
    </>
  );
}
