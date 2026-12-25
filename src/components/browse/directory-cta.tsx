import Link from 'next/link';
import type { DirectoryCtaContent } from '@/lib/content/pages/directory';

const BUTTON =
  'font-title-md text-title-md inline-flex items-center justify-center rounded-xl px-6 py-3 text-center transition focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white';

/** Navy "add your business" banner that closes the business directory. */
export function DirectoryCta({ content: c }: { content: DirectoryCtaContent }) {
  return (
    <section className="bg-hero-navy mt-16 flex flex-col gap-8 rounded-3xl p-8 text-white shadow-xl sm:p-12 md:flex-row md:items-center md:justify-between">
      <div className="max-w-2xl">
        <h2 className="font-headline-lg text-headline-lg-mobile md:text-headline-lg text-white">
          {c.heading}
        </h2>
        {c.body ? <p className="font-body-lg text-body-lg mt-2 text-white/90">{c.body}</p> : null}
      </div>
      <div className="flex shrink-0 flex-col gap-3 sm:flex-row md:flex-col">
        {c.primary.label && c.primary.href ? (
          <Link
            href={c.primary.href}
            className={`${BUTTON} bg-surface-card text-on-background hover:bg-surface-bright shadow-lg`}
          >
            {c.primary.label}
          </Link>
        ) : null}
        {c.secondary.label && c.secondary.href ? (
          <Link
            href={c.secondary.href}
            className={`${BUTTON} border border-white/40 text-white hover:bg-white/10`}
          >
            {c.secondary.label}
          </Link>
        ) : null}
      </div>
    </section>
  );
}
