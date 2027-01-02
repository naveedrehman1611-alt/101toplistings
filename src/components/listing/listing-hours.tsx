'use client';

import type { OpeningHour } from '@/lib/queries';
import { DAYS, hoursLabel, localClock, mondayFirst } from '@/lib/hours';
import type { ListingContent } from '@/lib/content/pages/directory';
import { OpenStatusBadge, useNow } from './open-status-badge';

/**
 * The week as the listing stored it, Monday first. Days without a row are left
 * out rather than guessed. The open/closed badge and today's row are worked out
 * in the browser, in the business's own time zone, so the page stays safe to
 * cache; both are left out when that zone is not known.
 */
export function ListingHours({
  hours,
  timeZone,
  labels,
}: {
  hours: OpeningHour[];
  timeZone: string | null;
  labels: ListingContent['hours'];
}) {
  const now = useNow();
  const today = now && timeZone ? localClock(now, timeZone).day : null;
  const rows = mondayFirst(
    hours.filter(
      (h) => Number.isInteger(h.day_of_week) && h.day_of_week >= 0 && h.day_of_week <= 6,
    ),
  );
  if (rows.length === 0) return null;

  return (
    <section className="surface-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-title-md text-title-md text-on-surface">{labels.heading}</h2>
        {timeZone ? (
          <OpenStatusBadge
            hours={rows}
            timeZone={timeZone}
            showDetail
            labels={{ open: labels.open_now, closed: labels.closed_now }}
          />
        ) : null}
      </div>
      <table className="font-body-md text-body-md mt-3 w-full">
        <caption className="sr-only">{labels.heading}</caption>
        <tbody>
          {rows.map((h) => {
            const isToday = h.day_of_week === today;
            return (
              <tr
                key={h.day_of_week}
                aria-current={isToday ? 'date' : undefined}
                className={
                  isToday
                    ? 'text-primary-container font-semibold'
                    : h.is_closed
                      ? 'text-secondary'
                      : 'text-on-surface'
                }
              >
                <th
                  scope="row"
                  className={`py-1.5 pr-4 text-left ${isToday ? 'font-semibold' : 'font-normal'}`}
                >
                  {DAYS[h.day_of_week]}
                </th>
                <td className="py-1.5 text-right">{hoursLabel(h)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {labels.note ? (
        <p className="font-body-sm text-body-sm text-secondary mt-3">{labels.note}</p>
      ) : null}
    </section>
  );
}
