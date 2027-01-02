import Image from 'next/image';
import { Icon } from '@/components/icon';
import type { SectionValues } from '@/lib/content/schema';
import type { ABOUT_PAGE } from '@/lib/content/pages/company';

/** "Naveed ur Rehman" → "NR": the first letters of the first and last names. */
export function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  const ends = words.length > 1 ? [words[0]!, words[words.length - 1]!] : words;
  return ends
    .map((w) => [...w][0])
    .join('')
    .toUpperCase();
}

/** A card for each person; nothing at all while no one has been added. */
export function TeamSection({ c }: { c: SectionValues<(typeof ABOUT_PAGE)['sections']['team']> }) {
  const members = c.members.filter((m) => m.name.trim());
  if (members.length === 0) return null;
  return (
    <section aria-labelledby="about-team" className="bg-white py-16 lg:py-20">
      <div className="container-page">
        <h2
          id="about-team"
          className="font-display text-on-surface text-[length:clamp(26px,3.2vw,40px)] leading-[1.2] font-extrabold"
        >
          {c.heading}
        </h2>
        {c.intro ? (
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-[var(--text-muted)]">
            {c.intro}
          </p>
        ) : null}
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((m, i) => {
            const skills = m.skills
              .split(/[,\n]/)
              .map((s) => s.trim())
              .filter(Boolean);
            const profile = /^https?:\/\/\S+$/.test(m.profile_url.trim())
              ? m.profile_url.trim()
              : '';
            return (
              <li key={i} className="surface-card flex min-w-0 flex-col p-6">
                {m.photo.src ? (
                  <Image
                    src={m.photo.src}
                    alt={m.photo.alt || m.name}
                    width={192}
                    height={192}
                    sizes="96px"
                    className="size-24 rounded-full bg-[var(--surface-2)] object-cover"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="bg-hero-navy font-display grid size-24 place-items-center rounded-full text-2xl font-extrabold text-white"
                  >
                    {initialsOf(m.name)}
                  </span>
                )}
                <h3 className="font-display text-on-surface mt-4 text-lg leading-snug font-extrabold wrap-break-word">
                  {m.name}
                </h3>
                {m.role ? (
                  <p className="mt-1 text-sm wrap-break-word text-[var(--text-muted)]">{m.role}</p>
                ) : null}
                {m.body ? (
                  <p className="text-on-surface mt-3 text-sm leading-relaxed wrap-break-word whitespace-pre-line">
                    {m.body}
                  </p>
                ) : null}
                {skills.length ? (
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {skills.map((s, j) => (
                      <li
                        key={j}
                        className="bg-brand-50 text-brand-800 rounded-md px-2.5 py-1 text-xs leading-snug font-bold wrap-break-word"
                      >
                        {s}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {profile ? (
                  <a
                    href={profile}
                    target="_blank"
                    rel="noopener"
                    aria-label={`${m.name}’s profile (opens in a new tab)`}
                    className="text-primary-container mt-4 inline-flex items-center gap-1 self-start text-sm font-bold hover:underline"
                  >
                    {/linkedin\.com/i.test(profile) ? 'LinkedIn' : 'View profile'}
                    <Icon name="north_east" size={15} />
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
