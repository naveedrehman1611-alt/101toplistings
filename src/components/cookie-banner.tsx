'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { OPEN_COOKIE_SETTINGS, setConsent, useConsent, type Consent } from '@/lib/consent';
import type { SiteContent } from '@/lib/content/pages/global';

const BTN =
  'font-display inline-flex h-11 flex-1 items-center justify-center rounded-lg px-5 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-container';

/**
 * Asks once before anything counts visits. Both answers are equally easy, and
 * the page behind stays usable, so nobody is pushed into accepting.
 */
export function CookieBanner({
  content,
  policy,
}: {
  content: SiteContent['cookies'];
  /** The address of the cookie policy; none when that page is hidden. */
  policy?: string;
}) {
  const consent = useConsent();
  const [reopened, setReopened] = useState(false);
  useEffect(() => {
    const open = () => setReopened(true);
    window.addEventListener(OPEN_COOKIE_SETTINGS, open);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS, open);
  }, []);

  if (consent === undefined || (consent !== null && !reopened)) return null;
  const answer = (choice: Consent) => {
    setConsent(choice);
    setReopened(false);
  };
  return (
    <section
      aria-label="Cookies"
      className="fixed inset-x-3 bottom-[calc(var(--bottom-bar,0px)+0.75rem)] z-50 rounded-2xl border border-[var(--border)] bg-white p-4 shadow-[0_12px_40px_rgb(6_35_71/0.22)] sm:right-auto sm:left-5 sm:w-[400px] sm:p-5"
    >
      <p className="text-on-surface text-sm leading-relaxed">
        {content.text}{' '}
        {policy && content.policy_label ? (
          <Link href={policy} className="text-brand-700 font-semibold underline">
            {content.policy_label}
          </Link>
        ) : null}
      </p>
      <div className="mt-3.5 flex gap-3">
        <button
          type="button"
          onClick={() => answer('decline')}
          className={`${BTN} text-on-surface hover:bg-ink-50 border border-[var(--border)] bg-white`}
        >
          {content.decline}
        </button>
        <button
          type="button"
          onClick={() => answer('accept')}
          className={`${BTN} bg-primary-container hover:bg-primary text-white`}
        >
          {content.accept}
        </button>
      </div>
    </section>
  );
}

/** Opens the bar again, so an answer can be changed at any time. */
export function CookieSettingsButton({ label, className }: { label: string; className: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS))}
      className={className}
    >
      {label}
    </button>
  );
}

/** Draws its children only for a visitor who accepted. */
export function AfterConsent({ children }: { children: ReactNode }) {
  return useConsent() === 'accept' ? <>{children}</> : null;
}
