import Link from 'next/link';
import { HUB_BUTTON } from '@/components/services-hub/hub-cta-band';
import type { SectionValues } from '@/lib/content/schema';
import type { PROJECTS_PAGE } from '@/lib/content/pages/projects';

export function ProjectCta({ c }: { c: SectionValues<(typeof PROJECTS_PAGE)['sections']['cta']> }) {
  const buttons = [
    { ...c.primary, look: 'bg-primary-container hover:bg-primary text-white' },
    {
      ...c.secondary,
      look: 'border-border-subtle text-on-surface hover:bg-ink-50 border bg-white',
    },
  ].filter((b) => b.label && b.href);
  if (!c.heading && buttons.length === 0) return null;
  return (
    <section aria-labelledby="project-cta" className="bg-white py-16 lg:py-20">
      <div className="container-page">
        <h2
          id="project-cta"
          className="font-display text-on-surface text-[length:clamp(26px,3.2vw,40px)] leading-[1.2] font-extrabold"
        >
          {c.heading}
        </h2>
        {c.body ? <p className="mt-3 text-base text-[var(--text-muted)]">{c.body}</p> : null}
        {buttons.length ? (
          <div className="mt-6 flex flex-col gap-3 min-[420px]:flex-row min-[420px]:flex-wrap">
            {buttons.map((b) => (
              <Link
                key={b.label}
                href={b.href}
                className={`${HUB_BUTTON} focus-visible:outline-primary-container! ${b.look}`}
              >
                {b.label}
              </Link>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
