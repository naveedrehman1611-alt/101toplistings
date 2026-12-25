import { fill } from '@/components/browse/fill';
import type { ListingContent } from '@/lib/content/pages/directory';
import { ExpandableText } from './expandable-text';
import { BOX, BOX_HEADING } from './styles';

/** Descriptions longer than this start clamped. Decided from the text, never measured. */
const COLLAPSE_AFTER_CHARS = 600;

export function ListingDescription({
  name,
  text,
  place,
  rating,
  labels,
}: {
  name: string;
  text: string | null;
  place: string | null;
  /** Null without reviews. */
  rating: number | null;
  labels: ListingContent['description'];
}) {
  const body = text?.trim();
  const facts = [
    { label: labels.location, value: place },
    {
      label: labels.average_rating,
      value: rating === null ? null : fill(labels.rating_value, { rating: rating.toFixed(1) }),
    },
  ].filter((f) => f.value);
  if (!body && facts.length === 0) return null;

  return (
    <section id="about" className={BOX}>
      <h2 className={`${BOX_HEADING} wrap-break-word`}>{fill(labels.heading, { name })}</h2>
      {body ? (
        <div className="mt-3 wrap-break-word">
          <ExpandableText
            text={body}
            collapsible={body.length > COLLAPSE_AFTER_CHARS}
            showMore={labels.show_more}
            showLess={labels.show_less}
          />
        </div>
      ) : null}
      {facts.length > 0 ? (
        <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          {facts.map((f) => (
            <div key={f.label} className="rounded-xl bg-[var(--surface-2)] px-4 py-3">
              <dt className="font-body-sm text-body-sm text-secondary">{f.label}</dt>
              <dd className="font-label-md text-label-md text-on-surface mt-0.5 font-semibold">
                {f.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
}
