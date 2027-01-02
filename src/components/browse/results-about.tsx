import { HoverPrefetchLink as Link } from '@/components/hover-prefetch-link';
import { InlineMarkdown } from '@/components/markdown';
import { paragraphs } from '@/lib/content/schema';

/**
 * What follows the listings on a category or city page: the part of its
 * introduction that did not go in the hero, then links to pages close to it.
 */
export function ResultsAbout({
  heading,
  text,
  relatedHeading = '',
  related = [],
}: {
  heading: string;
  /** Inline markdown; a blank line starts a new paragraph. */
  text: string;
  relatedHeading?: string;
  related?: { label: string; href: string }[];
}) {
  const showRelated = relatedHeading !== '' && related.length > 0;
  if (!text && !showRelated) return null;
  return (
    <div className="mt-14 border-t border-[var(--border)] pt-10">
      {text ? (
        <section className="max-w-3xl">
          <h2 className="font-headline-sm text-headline-sm text-on-surface">{heading}</h2>
          <div className="font-body-md text-body-md text-on-surface-variant mt-4 space-y-4">
            {paragraphs(text).map((p, i) => (
              <p key={i}>
                <InlineMarkdown text={p} />
              </p>
            ))}
          </div>
        </section>
      ) : null}
      {showRelated ? (
        <nav aria-label={relatedHeading} className={text ? 'mt-10' : undefined}>
          <h2 className="font-title-md text-title-md text-on-surface">{relatedHeading}</h2>
          <ul className="mt-4 flex flex-wrap gap-2.5">
            {related.map((r) => (
              <li key={r.href}>
                <Link
                  href={r.href}
                  className="hover:border-primary-container hover:text-primary-container focus-visible:outline-primary-container text-on-surface inline-flex min-h-10 items-center rounded-full border border-[var(--border)] bg-white px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  {r.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
