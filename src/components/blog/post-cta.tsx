import Link from 'next/link';
import type { BlogPostContent } from '@/lib/content/pages/directory';

const BUTTON =
  'font-label-md text-label-md inline-flex min-h-11 items-center justify-center rounded-lg px-5 py-2 text-center text-white transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

/** The navy banner that closes every article. */
export function PostCta({ content: c }: { content: BlogPostContent['cta'] }) {
  return (
    <section className="bg-hero-navy mt-14 flex flex-col gap-6 rounded-3xl p-8 text-white sm:p-10 md:flex-row md:items-center md:justify-between">
      <div>
        <h2 className="font-headline-md text-headline-md text-white">{c.heading}</h2>
        {c.body ? <p className="mt-1.5 text-white/85">{c.body}</p> : null}
      </div>
      <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
        {c.primary.label && c.primary.href ? (
          <Link href={c.primary.href} className={`${BUTTON} bg-primary-container hover:bg-primary`}>
            {c.primary.label}
          </Link>
        ) : null}
        {c.secondary.label && c.secondary.href ? (
          <Link
            href={c.secondary.href}
            className={`${BUTTON} border border-white/40 hover:bg-white/10`}
          >
            {c.secondary.label}
          </Link>
        ) : null}
      </div>
    </section>
  );
}
