'use client';

import { useSyncExternalStore } from 'react';

/**
 * The visitor's answer to the cookie bar, kept in their own browser. Nothing
 * that counts visits or loads from another company runs until it is "accept".
 */

export type Consent = 'accept' | 'decline';

const KEY = 'cookie-choice';
const CHANGED = 'cookie-choice-changed';
/** Raised by "Cookie settings" in the footer; the bar listens and opens again. */
export const OPEN_COOKIE_SETTINGS = 'cookie-settings-open';

// Storage can be blocked; the answer then lasts until the page is left.
let memory: Consent | null = null;

function read(): Consent | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'accept' || v === 'decline' ? v : memory;
  } catch {
    return memory;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  // Another tab answered.
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** undefined on the server and until the page is ready; null when not answered yet. */
export function useConsent(): Consent | null | undefined {
  return useSyncExternalStore<Consent | null | undefined>(subscribe, read, () => undefined);
}

export function setConsent(choice: Consent) {
  memory = choice;
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    // Kept in memory only.
  }
  const gaId = process.env.NEXT_PUBLIC_GA_ID;
  // Google's own switch: a page that had already loaded Analytics stops sending.
  if (gaId) {
    (window as unknown as Record<string, unknown>)[`ga-disable-${gaId}`] = choice === 'decline';
  }
  if (choice === 'decline') forgetAnalytics();
  window.dispatchEvent(new Event(CHANGED));
}

/** Deletes the _ga cookies, which sit on the widest domain the browser allowed. */
function forgetAnalytics() {
  const host = location.hostname.split('.');
  const domains = ['', ...host.map((_, i) => `; domain=.${host.slice(i).join('.')}`)];
  for (const cookie of document.cookie.split(';')) {
    const name = cookie.split('=')[0].trim();
    if (!name.startsWith('_ga')) continue;
    for (const d of domains) document.cookie = `${name}=; path=/; max-age=0${d}`;
  }
}
