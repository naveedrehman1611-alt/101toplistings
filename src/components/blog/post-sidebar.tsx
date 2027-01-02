import Image from 'next/image';
import Link from 'next/link';
import type { PostCardRow } from '@/lib/queries';
import type { BlogPostContent } from '@/lib/content/pages/directory';
import { mediaUrl } from '@/lib/media';
import { postDate } from './post-card';

const HEADING = 'font-title-md text-title-md text-[var(--text)]';

/** Latest posts, categories and the SEO audit box, beside an article. */
export function PostSidebar({
  latest,
  categories,
  headings,
  audit,
}: {
  latest: PostCardRow[];
  categories: { name: string; path: string; count: number }[];
  headings: BlogPostContent['sidebar'];
  audit: BlogPostContent['audit'];
}) {
  return (
    <>
      {latest.length ? (
        <section className="surface-card p-5">
          <h2 className={HEADING}>{headings.latest}</h2>
          <ul className="mt-3 space-y-3">
            {latest.map((p) => (
              <li key={p.id} className="flex gap-3">
                {p.cover ? (
                  <Image
                    src={mediaUrl(p.cover.path)}
                    alt=""
                    width={72}
                    height={54}
                    className="h-[54px] w-[72px] shrink-0 rounded-lg object-cover"
                  />
                ) : null}
                <div className="min-w-0 text-sm">
                  <Link
                    href={`/blog/${p.slug}`}
                    className="hover:text-primary-container line-clamp-2 font-semibold text-[var(--text)]"
                  >
                    {p.title}
                  </Link>
                  {p.published_at ? (
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {postDate(p.published_at)}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="surface-card p-5">
        <h2 className={HEADING}>{headings.categories}</h2>
        <ul className="mt-2 text-sm">
          {categories.map((c) => (
            <li key={c.path} className="flex justify-between gap-3 py-1.5">
              {c.count ? (
                <Link
                  href={c.path}
                  className="hover:text-primary-container text-[var(--text)] hover:underline"
                >
                  {c.name}
                </Link>
              ) : (
                // Nothing to read there yet, so no link to an empty page.
                <span className="text-[var(--text-muted)]">{c.name}</span>
              )}
              <span className="text-[var(--text-muted)]">{c.count}</span>
            </li>
          ))}
        </ul>
      </section>

      {audit.visible ? (
        <aside className="bg-hero-navy rounded-2xl p-5 text-white">
          <h2 className="font-title-md text-title-md text-white">{audit.heading}</h2>
          {audit.body ? <p className="mt-1.5 text-sm text-white/80">{audit.body}</p> : null}
          {audit.button.label && audit.button.href ? (
            <Link
              href={audit.button.href}
              className="bg-primary-container font-label-md text-label-md hover:bg-primary mt-4 inline-flex h-11 items-center rounded-lg px-5 text-white transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {audit.button.label}
            </Link>
          ) : null}
        </aside>
      ) : null}
    </>
  );
}
