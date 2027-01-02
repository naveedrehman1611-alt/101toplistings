import Link from 'next/link';
import type { ListingContent } from '@/lib/content/pages/directory';
import { OUTLINE } from './styles';

export function ListingReport({
  slug,
  labels,
}: {
  slug: string;
  labels: ListingContent['report_box'];
}) {
  return (
    <section className="surface-card p-5 text-center">
      <h2 className="font-title-md text-title-md text-on-surface">{labels.heading}</h2>
      <p className="font-body-sm text-body-sm text-secondary mt-2">{labels.body}</p>
      <Link href={`/listing/${slug}/report`} className={`${OUTLINE} mt-4`}>
        {labels.button}
      </Link>
    </section>
  );
}
