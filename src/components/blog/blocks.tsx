import Image from 'next/image';
import Link from 'next/link';
import { InlineMarkdown, safeHref } from '@/components/markdown';
import {
  embedFor,
  type CardItem,
  type FaqItem,
  type ImageAttrs,
  type Layout,
  type PriceItem,
} from '@/lib/blog-content';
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

export function FaqBlock({
  items,
  heading,
  id,
}: {
  items: FaqItem[];
  heading?: string;
  id?: string;
}) {
  const list = (
    <div className={`${heading ? 'mt-4' : 'mt-6'} space-y-3`}>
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
  if (!heading) return list;
  return (
    <div>
      <h2 id={id}>{heading}</h2>
      {list}
    </div>
  );
}

/** One row of boxes that wraps, or one box on each line. */
const boxes = (layout: Layout, min = '16rem') =>
  layout === 'list'
    ? { className: 'mt-6 grid gap-4' }
    : {
        className: 'mt-6 grid items-stretch gap-5',
        style: { gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${min}), 1fr))` },
      };

/** A box's title is the link, unless the box has a button of its own. */
function BoxTitle({ title, href }: { title: string; href?: string }) {
  if (!title) return null;
  return (
    <h3 className="font-display m-0 text-lg font-bold text-[var(--text)]" style={{ margin: 0 }}>
      {href ? (
        <Link
          href={href}
          className="text-brand-700 underline underline-offset-2 hover:no-underline"
        >
          {title}
        </Link>
      ) : (
        title
      )}
    </h3>
  );
}

const plain = (text: string) =>
  text.split(/\n+/).map((line, i) => (
    <p key={i} className="m-0 min-h-0" style={{ marginTop: i ? 8 : 6, minHeight: 0 }}>
      <InlineMarkdown text={line} />
    </p>
  ));

export function CardsBlock({ items, layout }: { items: CardItem[]; layout: Layout }) {
  const list = layout === 'list';
  return (
    <div {...boxes(layout)}>
      {items.map((c, i) => {
        const href = c.href ? (safeHref(c.href) ?? undefined) : undefined;
        return (
          <div
            key={i}
            className={`surface-card flex min-w-0 overflow-hidden ${list ? 'flex-col sm:flex-row' : 'flex-col'}`}
          >
            {c.image ? (
              <Image
                src={mediaUrl(c.image.path)}
                alt={c.image.alt}
                width={c.image.width ?? 800}
                height={c.image.height ?? 500}
                sizes={
                  list ? '(min-width: 640px) 220px, 100vw' : '(min-width: 1024px) 400px, 100vw'
                }
                className={
                  list
                    ? 'aspect-[16/10] w-full object-cover sm:aspect-auto sm:w-52 sm:shrink-0'
                    : 'aspect-[16/10] w-full object-cover'
                }
              />
            ) : null}
            <div className="flex min-w-0 flex-1 flex-col p-5">
              <BoxTitle title={c.title} href={c.label ? undefined : href} />
              {c.text ? plain(c.text) : null}
              {c.label && href ? (
                <p className="m-0 mt-auto pt-4" style={{ minHeight: 0 }}>
                  <Link href={href} className={GREEN_BUTTON}>
                    {c.label}
                  </Link>
                </p>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function PricingBlock({ items, layout }: { items: PriceItem[]; layout: Layout }) {
  const list = layout === 'list';
  return (
    <div {...boxes(layout, '17rem')}>
      {items.map((p, i) => {
        const href = p.href ? safeHref(p.href) : null;
        return (
          <div
            key={i}
            className={`surface-card flex min-w-0 flex-col p-6 ${
              p.recommended ? 'border-primary-container border-2' : ''
            }`}
          >
            <div className={list ? 'sm:flex sm:items-baseline sm:justify-between sm:gap-6' : ''}>
              <h3
                className="font-display text-lg font-bold text-[var(--text)]"
                style={{ margin: 0 }}
              >
                {p.name}
                {p.recommended ? (
                  <span className="bg-primary-container text-on-primary ml-2 inline-block rounded-full px-2.5 py-0.5 align-middle text-xs font-semibold">
                    Recommended
                  </span>
                ) : null}
              </h3>
              {p.price ? (
                <p className="m-0" style={{ marginTop: list ? 0 : 8, minHeight: 0 }}>
                  <span className="font-display text-3xl font-extrabold text-[var(--text)]">
                    {p.price}
                  </span>{' '}
                  {p.per}
                </p>
              ) : null}
            </div>
            {p.text ? plain(p.text) : null}
            {p.points ? (
              <ul className="list-none pl-0" style={{ listStyle: 'none', paddingLeft: 0 }}>
                {p.points
                  .split('\n')
                  .map((l) => l.trim())
                  .filter(Boolean)
                  .map((l, n) => (
                    <li key={n} className="flex items-start gap-2">
                      <span aria-hidden className="text-primary-container font-bold">
                        ✓
                      </span>
                      <span className="min-w-0">{l}</span>
                    </li>
                  ))}
              </ul>
            ) : null}
            {p.label && href ? (
              <p className="m-0 mt-auto pt-5" style={{ minHeight: 0 }}>
                <Link href={href} className={`${GREEN_BUTTON} ${list ? '' : 'w-full'}`}>
                  {p.label}
                </Link>
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** A page inside this one, as a card on it. */
export type PageCard = {
  path: string;
  title: string;
  text: string;
  /** Only ever seen in the admin's preview. */
  draft?: boolean;
};

export function PageCards({
  pages,
  layout,
  heading,
  id,
}: {
  pages: PageCard[];
  layout: Layout;
  heading?: string;
  id?: string;
}) {
  return (
    <div>
      {heading ? <h2 id={id}>{heading}</h2> : null}
      <div {...boxes(layout)}>
        {pages.map((p) => (
          <div key={p.path} className="surface-card min-w-0 p-5">
            <BoxTitle title={p.title} href={p.path} />
            {p.text ? plain(p.text) : null}
            {p.draft ? (
              <p className="text-sm font-semibold text-[#92400E]" style={{ marginTop: 8 }}>
                Draft: visitors see this card after you publish that page.
              </p>
            ) : null}
          </div>
        ))}
      </div>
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

/** Businesses of a category or city. No phone numbers: a card only leads to the profile. */
export function BusinessesBlock({
  listings,
  layout,
  label,
}: {
  listings: ArticleListing[];
  layout: Layout;
  label: string;
}) {
  if (!listings.length) return null;
  return (
    <div {...boxes(layout, '18rem')}>
      {listings.map((l) => (
        <div key={l.slug} className="grid [&>aside]:mt-0">
          <ListingBlock listing={l} label={label} />
        </div>
      ))}
    </div>
  );
}
