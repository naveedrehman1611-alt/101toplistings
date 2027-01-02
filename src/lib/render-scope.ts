import 'server-only';
import { cache } from 'react';
import type { SiteSettings } from './site-settings';

/**
 * What one render knows about the page of the website it is drawing. Two things
 * are set here, both before the page itself runs: the page is drawn at another
 * address than the code gives it (it was moved in Admin → Pages), or it is drawn
 * from texts and settings nobody has saved yet (the preview in the admin).
 */
export type ContentRow = { data: unknown; is_enabled: boolean };

export type SitePreview = {
  route: string;
  /** Saved texts replaced for this render; null means the website's own words. */
  rows: ReadonlyMap<string, ContentRow | null>;
  settings: SiteSettings | null;
  /** Read the title and description of the code instead of the ones saved for search engines. */
  ownMeta?: boolean;
  /** Parts carry data-part, so that a click can open them in the editor. */
  marked: boolean;
};

type Scope = { at: string | null; preview: SitePreview | null };

/** One object for each request, thanks to React's cache. */
export const renderScope = cache((): Scope => ({ at: null, preview: null }));
