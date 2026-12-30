'use client';

import { useEffect, useRef } from 'react';

/** Milliseconds from the page being ready to the form being sent; see isBot(). */
export const TOOK_FIELD = 'took';

/**
 * Two traps for bots, inside any public form. "website" is a honeypot: people
 * never see it, bots fill it in. "took" says how long the visitor needed; it
 * stays blank without JavaScript, which is not held against anyone.
 */
export function FormGuard() {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = ref.current;
    const form = input?.form;
    if (!input || !form) return;
    const start = performance.now();
    const stamp = () => {
      input.value = String(Math.round(performance.now() - start));
    };
    // Capture, so it runs before React reads the form.
    window.addEventListener('submit', stamp, { capture: true });
    return () => window.removeEventListener('submit', stamp, { capture: true });
  }, []);
  return (
    <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
      <label>
        Website
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      <input ref={ref} type="hidden" name={TOOK_FIELD} />
    </div>
  );
}
