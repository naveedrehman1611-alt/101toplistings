import Link from 'next/link';
import type { OwnBusinessContent } from '@/lib/content/pages/directory';

/** The "Own a business?" box: under the filters, or after the results on a phone. */
export function OwnBusinessCard({ content: c }: { content: OwnBusinessContent }) {
  return (
    <aside className="bg-brand-50 rounded-2xl border border-[var(--border)] p-5">
      <h2 className="font-title-md text-title-md text-on-surface">{c.heading}</h2>
      {c.body ? (
        <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">{c.body}</p>
      ) : null}
      {c.button.label && c.button.href ? (
        <Link
          href={c.button.href}
          className="bg-primary-container font-label-md text-label-md text-on-primary hover:bg-primary focus-visible:ring-primary-container mt-4 inline-flex h-11 items-center rounded-lg px-5 shadow-xs transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden"
        >
          {c.button.label}
        </Link>
      ) : null}
    </aside>
  );
}
