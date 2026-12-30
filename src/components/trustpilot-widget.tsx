'use client';

import Script from 'next/script';
import { useEffect } from 'react';
import { useConsent } from '@/lib/consent';

const SCRIPT = 'https://widget.trustpilot.com/bootstrap/v5/tp.widget.bootstrap.min.js';

declare global {
  interface Window {
    Trustpilot?: { loadFromElement: (el: HTMLElement, forceReload?: boolean) => void };
  }
}

/**
 * Draws every button on the page that is still our plain link. Trustpilot swaps
 * the link for an iframe, so one that has it is already drawn. All of them, not
 * only the one that asked for the script: the visitor may have moved to another
 * page while it was loading.
 */
function drawAll() {
  if (!window.Trustpilot) return;
  for (const el of document.querySelectorAll<HTMLElement>('.trustpilot-widget')) {
    if (!el.querySelector('iframe')) window.Trustpilot.loadFromElement(el);
  }
}

/**
 * Trustpilot's own "Review us on Trustpilot" button (their Review Collector
 * widget). The link inside is in the page's HTML, and it is what stays when the
 * script is blocked, has not arrived yet, or the visitor has not accepted cookies. next/script loads the script once
 * for the whole site, also after moving to another page without a reload. The
 * height is reserved, so nothing jumps.
 */
export function TrustpilotWidget({
  href,
  label = 'Review us on Trustpilot',
  className = '',
}: {
  /** Our Trustpilot page. */
  href: string;
  label?: string;
  className?: string;
}) {
  const allowed = useConsent() === 'accept';
  // The script may have arrived with an earlier page.
  useEffect(() => {
    if (allowed) drawAll();
  }, [allowed]);

  return (
    <div className={`relative h-[52px] w-full max-w-full overflow-hidden ${className}`}>
      <div
        className="trustpilot-widget size-full"
        data-locale="en-US"
        data-template-id="56278e9abfbbba0bdcd568bc"
        data-businessunit-id="6b311bc7a5702842b7edc1d1"
        data-style-height="52px"
        data-style-width="100%"
      >
        <a
          href={href}
          target="_blank"
          rel="noopener"
          className="text-brand-700 flex size-full items-center justify-center text-center text-sm font-semibold hover:underline"
        >
          {label}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
      {allowed ? (
        <Script id="trustpilot" src={SCRIPT} strategy="lazyOnload" onLoad={drawAll} />
      ) : null}
    </div>
  );
}
