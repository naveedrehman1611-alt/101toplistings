/** Classes shared by the listing page's boxes and buttons. */
export const BOX = 'surface-card scroll-mt-14 p-5 sm:p-6';
export const BOX_HEADING = 'font-headline-sm text-headline-sm text-on-surface';
const BUTTON =
  'font-label-md text-label-md focus-visible:ring-primary-container inline-flex h-11 items-center justify-center gap-2 rounded-lg px-5 transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden';
export const PRIMARY = `${BUTTON} bg-primary-container text-on-primary hover:bg-primary shadow-xs`;
export const OUTLINE = `${BUTTON} border border-[var(--border)] bg-surface-card text-on-surface hover:bg-[#f1f5f9]`;
export const PILL =
  'border-border-subtle bg-surface-card text-on-surface font-label-sm text-label-sm inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5';
