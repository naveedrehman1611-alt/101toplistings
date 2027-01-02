/** Digits of a listing phone number left readable on the public site. */
const VISIBLE_DIGITS = 4;

/**
 * A listing's phone number with every digit after the first four (at most half
 * of them) replaced by a dot, e.g. "03077139416" → "0307 •••••••". Public reads
 * mask the number before it leaves the server, so the full number is in neither
 * the HTML nor the RSC payload. The owner dashboard and admin read the table
 * directly and keep it.
 */
export function maskPhone(phone: string | null | undefined): string | null {
  const value = phone?.trim();
  if (!value) return null;
  // Never more than half the digits, so even a short number is never whole.
  const visible = Math.min(VISIBLE_DIGITS, Math.floor(value.replace(/\D/g, '').length / 2));
  let seen = 0;
  let cut = -1;
  const masked = value.replace(/\d/g, (digit, index: number) => {
    seen += 1;
    if (seen === visible) cut = index + 1;
    return seen <= visible ? digit : '•';
  });
  // An unbroken run of digits reads better split where the dots begin.
  return cut > 0 && cut < masked.length && /^\d+$/.test(value)
    ? `${masked.slice(0, cut)} ${masked.slice(cut)}`
    : masked;
}

/** A run of digits with the separators people type in a phone number. */
const PHONE_LIKE =
  /(?<![\p{L}\p{N}.,$€£₹])(?:\+|00)?\(?\d[\d ()\u00a0.\-–]{6,24}\d(?![\p{L}\p{N}]|,\d|\/\d{1,2}(?!\d))/gu;

/** Years, dates and other number groups that are long enough to look like a phone number. */
function isDateOrYears(run: string): boolean {
  if (/^\d{1,4}([-./])\d{1,2}\1\d{1,4}$/.test(run)) return true;
  const groups = run.split(/\D+/).filter(Boolean);
  return groups.length > 1 && groups.every((g) => /^(?:19|20)\d\d$/.test(g));
}

/**
 * Free text (a listing's description, tagline or SEO text) with any phone
 * number typed inside it masked like the phone field itself. Only runs of 9 to
 * 15 digits count, or 8 and more after a "+", so years, prices, postal codes
 * and "24/7" stay as they were. The stored text is never changed.
 */
export function maskPhonesInText<T extends string | null | undefined>(text: T): T {
  if (!text) return text;
  return text.replace(PHONE_LIKE, (run) => {
    const digits = run.replace(/\D/g, '').length;
    const international = /^(?:\+|00)/.test(run);
    if (digits > 15 || digits < (international ? 8 : 9) || isDateOrYears(run)) return run;
    return maskPhone(run) ?? run;
  }) as T;
}
