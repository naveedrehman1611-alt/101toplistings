import Image from 'next/image';
import Link from 'next/link';
import { InlineMarkdown, safeHref } from '@/components/markdown';
import { embedFor, type FaqItem, type ImageAttrs } from '@/lib/blog-content';
import { mediaUrl } from '@/lib/media';

/**
 * The article blocks that are more than text. No server-only imports: the
 * public page renders them on the server, and the admin's editor shows the same
 * components while someone writes.
 */

const WIDTH = {
  full: 'w-full',
  medium: 'mx-auto w-full sm:w-3/4',
  small: 'mx-auto w-full sm:w-1/2',
};

export function ImageBlock({ attrs: a }: { attrs: ImageAttrs }) {
  return (
    <figure className={`mt-6 ${WIDTH[a.size] ?? WIDTH.full}`}>
      <Image
        src={mediaUrl(a.path)}
        alt={a.alt}
        width={a.width ?? 1200}
        height={a.height ?? 675}
        sizes="(min-width: 1024px) 800px, 100vw"
        className="h-auto w-full rounded-xl"
      />
      {a.caption ? (
        <figcaption className="mt-2 text-center text-sm text-[var(--text-muted)]">
          {a.caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

/** A player from one of the allowed sites. Nothing loads until it is near the screen. */
export function EmbedBlock({ url, caption }: { url: string; caption?: string }) {
  const e = embedFor(url);
  if (!e) return null;
  const title = caption || `${e.provider} ${e.kind === 'social' ? 'post' : e.kind}`;
  return (
    <figure className="mt-6">
      {e.provider === 'Audio' ? (
        <audio controls preload="none" src={e.src} aria-label={title} className="w-full" />
      ) : (
        <iframe
          src={e.src}
          title={title}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          className={`block w-full rounded-xl border border-[var(--border)] ${
            e.height ? '' : 'aspect-video bg-[#0b1f3a]'
          } ${e.kind === 'social' ? 'mx-auto max-w-[540px]' : ''}`}
          style={e.height ? { height: e.height } : undefined}
        />
      )}
      {caption ? (
        <figcaption className="mt-2 text-center text-sm text-[var(--text-muted)]">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

const GREEN_BUTTON =
  'bg-primary-container font-label-md text-label-md text-on-primary hover:bg-primary focus-visible:ring-primary-container inline-flex min-h-11 items-center justify-center rounded-lg px-5 py-2 text-center transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden';

export function ButtonBlock({ label, href }: { label: string; href: string }) {
  const safe = safeHref(href);
  if (!safe) return null;
  return (
    <p className="mt-6">
      <Link href={safe} className={GREEN_BUTTON}>
        {label}
      </Link>
    </p>
  );
}

export function CtaBlock({
  heading,
  text,
  label,
  href,
}: {
  heading: string;
  text?: string;
  label?: string;
  href?: string;
}) {
  const safe = href ? safeHref(href) : null;
  return (
    <aside className="bg-hero-navy mt-8 flex flex-col gap-4 rounded-2xl p-6 text-white sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-display m-0 text-lg font-bold text-white">{heading}</p>
        {text ? <p className="m-0 mt-1 text-white/80">{text}</p> : null}
      </div>
      {label && safe ? (
        <Link href={safe} className={`${GREEN_BUTTON} shrink-0`}>
          {label}
        </Link>
      ) : null}
    </aside>
  );
}

export function FaqBlock({ items }: { items: FaqItem[] }) {
  return (
    <div className="mt-6 space-y-3">
      {items.map((i, n) => (
        <details key={n} className="group surface-card">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-3.5 font-semibold text-[var(--text)] [&::-webkit-details-marker]:hidden">
            {i.question}
            <span aria-hidden className="shrink-0 transition-transform group-open:rotate-180">
              ▾
            </span>
          </summary>
          <div className="px-5 pb-4">
            {i.answer.split(/\n+/).map((line, j) => (
              <p key={j} className={j ? undefined : 'mt-0'}>
                <InlineMarkdown text={line} />
              </p>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}

export type ArticleListing = {
  slug: string;
  name: string;
  place: string;
  category: string;
  logo: string | null;
  rating: string;
};

export function ListingBlock({ listing: l, label }: { listing: ArticleListing; label: string }) {
  return (
    <aside className="surface-card mt-6 flex flex-wrap items-center gap-4 p-5">
      {l.logo ? (
        <Image
          src={l.logo}
          alt=""
          width={56}
          height={56}
          className="size-14 shrink-0 rounded-xl border border-[var(--border)] object-contain p-1"
        />
      ) : (
        <span
          aria-hidden
          className="bg-brand-50 text-brand-700 font-display grid size-14 shrink-0 place-items-center rounded-xl text-xl font-bold"
        >
          {Array.from(l.name.trim())[0]?.toUpperCase()}
        </span>
      )}
      <div className="min-w-0 flex-1 basis-40">
        <p className="font-display m-0 min-h-0 font-bold text-[var(--text)]">{l.name}</p>
        <p className="m-0 min-h-0 text-sm">
          {[l.category, l.place, l.rating].filter(Boolean).join(' · ')}
        </p>
      </div>
      <Link href={`/listing/${l.slug}`} className={`${GREEN_BUTTON} shrink-0`}>
        {label}
      </Link>
    </aside>
  );
}
