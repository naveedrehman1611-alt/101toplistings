import Image from 'next/image';
import Link from 'next/link';
import type { PostCardRow } from '@/lib/queries';
import { mediaUrl } from '@/lib/media';
import { Icon } from '@/components/icon';
import { fill } from '@/components/browse/fill';

// Dates are publication days in Pakistan, whatever the server's time zone.
const DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Karachi',
});
export function postDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : DATE.format(d);
}

export type PostCardLabels = { read_time: string; read_more: string };

/**
 * One post in the blog's lists. `featured` is the large one at the top of the
 * blog: picture and text side by side on a computer.
 */
export function PostCard({
  post: p,
  labels,
  featured = false,
  badge,
  as: Heading = 'h2',
}: {
  post: PostCardRow;
  labels: PostCardLabels;
  featured?: boolean;
  /** A word over the picture, such as "Featured". */
  badge?: string;
  as?: 'h2' | 'h3';
}) {
  const meta = [
    p.category?.name,
    p.published_at ? postDate(p.published_at) : '',
    p.read_minutes ? fill(labels.read_time, { minutes: p.read_minutes }) : '',
  ].filter(Boolean);
  return (
    <article
      className={`group surface-card relative flex h-full flex-col overflow-hidden transition-shadow hover:shadow-lg ${
        featured ? 'lg:grid lg:grid-cols-2' : ''
      }`}
    >
      <div
        className={`relative aspect-video overflow-hidden bg-[var(--surface-2)] ${
          featured ? 'lg:aspect-auto lg:min-h-80' : ''
        }`}
      >
        {p.cover ? (
          <Image
            // Decorative: the title below is the link's text.
            src={mediaUrl(p.cover.path)}
            alt=""
            fill
            preload={featured}
            sizes={
              featured
                ? '(min-width: 1024px) 600px, 100vw'
                : '(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw'
            }
            className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-105"
          />
        ) : (
          <span className="bg-hero-navy grid size-full place-items-center">
            <Icon name="chat" size={featured ? 56 : 40} className="text-white/50" />
          </span>
        )}
        {badge ? (
          <span className="bg-primary-container absolute top-4 left-4 rounded-full px-3 py-1 text-xs font-bold text-white">
            {badge}
          </span>
        ) : null}
      </div>
      <div className={`flex flex-1 flex-col ${featured ? 'p-6 lg:justify-center lg:p-10' : 'p-5'}`}>
        {meta.length ? (
          <p className="text-[0.8125rem] text-[var(--text-muted)]">{meta.join(' · ')}</p>
        ) : null}
        <Heading
          className={`mt-2 leading-snug text-[var(--text)] ${
            featured ? 'font-headline-md text-headline-md' : 'font-title-md text-title-md'
          }`}
        >
          <Link
            href={`/blog/${p.slug}`}
            className="focus-visible:after:ring-primary-container group-hover:text-primary-container outline-hidden transition-colors after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-inset"
          >
            {p.title}
          </Link>
        </Heading>
        {p.standfirst ? (
          <p
            className={`mt-2 text-[var(--text-muted)] ${featured ? 'line-clamp-4' : 'line-clamp-3 text-sm'}`}
          >
            {p.standfirst}
          </p>
        ) : null}
        <p aria-hidden className="text-primary-container mt-auto pt-3 text-sm font-semibold">
          {labels.read_more} →
        </p>
      </div>
    </article>
  );
}
