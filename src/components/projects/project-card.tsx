import Image from 'next/image';
import Link from 'next/link';
import { Icon } from '@/components/icon';
import { HUB_BUTTON } from '@/components/services-hub/hub-cta-band';
import type { Project } from '@/lib/projects';

/** Where a card stands. The two service pages show only their own side of the work. */
export type ProjectPlace = 'web' | 'seo' | 'all';

export type ProjectLabels = {
  tag_web: string;
  tag_seo: string;
  see: string;
  visit: string;
};

export function ProjectTags({
  project: p,
  labels,
  place = 'all',
}: {
  project: Project;
  labels: Pick<ProjectLabels, 'tag_web' | 'tag_seo'>;
  place?: ProjectPlace;
}) {
  const tags = [
    place !== 'seo' && p.on_web ? labels.tag_web : '',
    place !== 'web' && p.on_seo ? labels.tag_seo : '',
  ].filter(Boolean);
  if (tags.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {tags.map((t) => (
        <li
          key={t}
          className="bg-brand-50 text-brand-800 rounded-md px-2.5 py-1 text-xs leading-snug font-bold"
        >
          {t}
        </li>
      ))}
    </ul>
  );
}

/** Picture on the left and words on the right; on a phone the picture goes on top. */
export function ProjectCard({
  project: p,
  labels,
  place = 'all',
}: {
  project: Project;
  labels: ProjectLabels;
  place?: ProjectPlace;
}) {
  const line = (place === 'web' ? p.web_line : place === 'seo' ? p.seo_line : '') || p.summary;
  return (
    <li className={`surface-card grid overflow-hidden ${p.cover ? 'md:grid-cols-2' : 'max-w-2xl'}`}>
      {p.cover ? (
        <Link
          href={`/projects/${p.slug}`}
          tabIndex={-1}
          aria-hidden="true"
          className="relative block aspect-[16/10] bg-[var(--surface-2)] md:aspect-auto md:min-h-[320px]"
        >
          <Image
            src={p.cover.src}
            alt=""
            fill
            sizes="(min-width: 1280px) 600px, (min-width: 768px) 50vw, 100vw"
            className="object-cover object-top"
          />
        </Link>
      ) : null}
      <div className="flex min-w-0 flex-col justify-center p-6 sm:p-8">
        <ProjectTags project={p} labels={labels} place={place} />
        <h3 className="font-display text-on-surface mt-3 text-xl leading-snug font-extrabold wrap-break-word">
          {p.name}
        </h3>
        {line ? (
          <p className="mt-2 text-[15px] leading-relaxed wrap-break-word text-[var(--text-muted)]">
            {line}
          </p>
        ) : null}
        <div className="mt-6 flex flex-col gap-3 min-[420px]:flex-row min-[420px]:flex-wrap">
          <Link
            href={`/projects/${p.slug}`}
            aria-label={`${labels.see}: ${p.name}`}
            className={`${HUB_BUTTON} bg-primary-container hover:bg-primary focus-visible:outline-primary-container! text-white`}
          >
            {labels.see}
          </Link>
          {p.website_url && labels.visit ? (
            <a
              href={p.website_url}
              target="_blank"
              rel="noopener"
              aria-label={`${labels.visit}: ${p.name} (opens in a new tab)`}
              className={`${HUB_BUTTON} border-border-subtle text-on-surface hover:bg-ink-50 focus-visible:outline-primary-container! border`}
            >
              {labels.visit}
              <Icon name="north_east" size={16} />
            </a>
          ) : null}
        </div>
      </div>
    </li>
  );
}

/** A heading and the cards of one page. Nothing at all while there are none. */
export function ProjectsSection({
  id,
  heading,
  intro,
  projects,
  labels,
  place = 'all',
  more,
  className = 'bg-hero-strip',
}: {
  id: string;
  heading: string;
  intro?: string;
  projects: Project[];
  labels: ProjectLabels;
  place?: ProjectPlace;
  /** Text of the link to every project; blank for none. */
  more?: string;
  className?: string;
}) {
  if (projects.length === 0) return null;
  return (
    <section aria-labelledby={id} className={`py-16 lg:py-20 ${className}`}>
      <div className="container-page">
        <h2
          id={id}
          className="font-display text-on-surface text-[length:clamp(26px,3.2vw,40px)] leading-[1.2] font-extrabold"
        >
          {heading}
        </h2>
        {intro ? (
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-[var(--text-muted)]">
            {intro}
          </p>
        ) : null}
        <ul className="mt-8 grid gap-6">
          {projects.map((p) => (
            <ProjectCard key={p.slug} project={p} labels={labels} place={place} />
          ))}
        </ul>
        {more ? (
          <p className="mt-6">
            <Link
              href="/projects"
              className="text-primary-container inline-flex items-center gap-1.5 text-sm font-bold hover:underline"
            >
              {more}
              <Icon name="arrow_forward" size={18} />
            </Link>
          </p>
        ) : null}
      </div>
    </section>
  );
}
