import Image from 'next/image';
import Link from 'next/link';

/** The person named on a post: the author chosen for it, or the About page's founder. */
export type PostAuthor = {
  name: string;
  role: string;
  bio: string;
  photo: string | null;
  /** Their own page: a profile elsewhere, or /about for the founder. */
  href: string;
  founder: boolean;
};

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => Array.from(w)[0]?.toUpperCase() ?? '')
    .join('');

export function AuthorPhoto({ author, size }: { author: PostAuthor; size: number }) {
  return author.photo ? (
    <Image
      src={author.photo}
      alt=""
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className="shrink-0 rounded-full object-cover"
    />
  ) : (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      className="bg-primary-container font-display inline-grid shrink-0 place-items-center rounded-full font-bold text-white"
    >
      {initials(author.name)}
    </span>
  );
}

export function AuthorName({ author, className }: { author: PostAuthor; className?: string }) {
  if (!author.href) return <span className={className}>{author.name}</span>;
  return author.href.startsWith('/') ? (
    <Link href={author.href} className={`${className ?? ''} hover:underline`}>
      {author.name}
    </Link>
  ) : (
    <a
      href={author.href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${className ?? ''} hover:underline`}
    >
      {author.name}
    </a>
  );
}

/** "Written by" at the end of an article, and the Author bio block inside one. */
export function AuthorBox({ author, label }: { author: PostAuthor; label: string }) {
  return (
    <section
      aria-label={`${label} ${author.name}`}
      className="surface-card mt-6 flex items-start gap-4 p-5"
    >
      <AuthorPhoto author={author} size={64} />
      <div className="min-w-0 text-sm leading-relaxed text-[var(--text-muted)]">
        <p className="m-0 min-h-0">{label}</p>
        <p className="font-display m-0 min-h-0 text-lg font-bold text-[var(--text)]">
          <AuthorName author={author} className="text-[var(--text)]" />
        </p>
        {author.role ? <p className="m-0 min-h-0">{author.role}</p> : null}
        {author.bio ? <p className="m-0 mt-2 min-h-0">{author.bio}</p> : null}
      </div>
    </section>
  );
}
