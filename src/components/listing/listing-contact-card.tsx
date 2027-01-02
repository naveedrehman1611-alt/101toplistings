import { fill } from '@/components/browse/fill';
import type { ListingContent } from '@/lib/content/pages/directory';

/** The navy box at the top of the side column; its button goes to the message form. */
export function ListingContactCard({
  name,
  labels,
}: {
  name: string;
  labels: ListingContent['contact_card'];
}) {
  return (
    <section className="bg-hero-navy rounded-2xl p-6 text-white shadow-lg">
      <h2 className="font-headline-sm text-headline-sm wrap-break-word text-white">
        {fill(labels.heading, { name })}
      </h2>
      <p className="font-body-md text-body-md mt-2 text-white/80">{labels.body}</p>
      <a
        href="#contact-author"
        className="bg-primary-container font-label-md text-label-md hover:bg-primary mt-5 flex h-11 items-center justify-center rounded-lg px-5 text-white transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        {labels.button}
      </a>
    </section>
  );
}
