'use client';

import { useSyncExternalStore } from 'react';
import type { OpeningHour } from '@/lib/queries';
import { openStatus } from '@/lib/hours';

const MINUTE = 60_000;

function subscribe(onChange: () => void) {
  const id = window.setInterval(onChange, MINUTE);
  return () => window.clearInterval(id);
}

const currentMinute = () => Math.floor(Date.now() / MINUTE);
const noMinuteOnServer = () => null;

/** The current minute, kept up to date in the browser; null on the server. */
export function useNow(): Date | null {
  const minute = useSyncExternalStore(subscribe, currentMinute, noMinuteOnServer);
  return minute === null ? null : new Date(minute * MINUTE);
}

/**
 * Live "Open now" / "Closed now" badge.
 *
 * Worked out in the browser, never at render: listing pages are ISR-cached for
 * minutes at a time and the server clock is UTC, so a server-rendered status
 * would be wrong for part of every day. The server snapshot is null, so the
 * badge renders nothing until hydration (no mismatch), then re-checks every
 * minute. The clock is the business's own time zone (see lib/hours.ts).
 */
export function OpenStatusBadge({
  hours,
  timeZone,
  showDetail = false,
  labels = { open: 'Open now', closed: 'Closed now' },
}: {
  hours: OpeningHour[];
  /** The business's own zone (lib/time-zones.ts). */
  timeZone: string;
  showDetail?: boolean;
  labels?: { open: string; closed: string };
}) {
  const now = useNow();
  if (!now) return null;
  const status = openStatus(hours, now, timeZone);
  if (!status) return null;

  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span
        className={`font-label-sm text-label-sm inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold ${
          status.open
            ? 'bg-brand-50 text-primary-container'
            : 'text-on-error-container bg-[#fdeceb]'
        }`}
      >
        <span
          aria-hidden
          className={`size-1.5 rounded-full ${status.open ? 'bg-brand-500' : 'bg-error'}`}
        />
        {status.open ? labels.open : labels.closed}
      </span>
      {showDetail && status.detail ? (
        <span className="font-body-sm text-body-sm text-secondary">{status.detail}</span>
      ) : null}
    </span>
  );
}
