import 'server-only';
import { revalidatePath, updateTag } from 'next/cache';
import { check } from './action-flow';
import { getCurrentUser, roleAtLeast } from './auth';
import { ContentError } from './blog-content';
import type { PageImage } from './custom-page';
import { FormError, errorMessage } from './form-data';
import { SEARCH_TAG, tableTag } from './supabase';
import { createClient } from './supabase-server';

/**
 * What the actions of Admin → Pages share. They answer with the outcome rather
 * than redirecting: a redirect would take the unsaved page with it.
 */

export type Db = Awaited<ReturnType<typeof createClient>>;
export type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

/** Which tab the admin has to open to put the mistake right. */
export type PageTab = 'content' | 'menu' | 'seo';

export class ConflictError extends FormError {}
export class PageError extends FormError {
  constructor(
    message: string,
    readonly tab: PageTab,
    readonly field?: string,
    readonly href?: string,
  ) {
    super(message);
  }
}

export async function asEditor<T>(
  run: (db: Db, user: { id: string; admin: boolean }) => Promise<T>,
): Promise<Result<T>> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      throw new FormError(
        'You have been signed out. Sign in again in another tab, then try again here. Your page is still on this screen.',
      );
    }
    if (!roleAtLeast(user.role, 'editor')) {
      throw new FormError('You do not have permission to do that.');
    }
    const admin = roleAtLeast(user.role, 'admin');
    return { ok: true, ...(await run(await createClient(), { id: user.id, admin })) };
  } catch (e) {
    if (e instanceof ContentError) return { ok: false, error: e.message };
    if (e instanceof ConflictError) {
      return { ok: false, error: e.message, conflict: true } as Result<T>;
    }
    if (e instanceof PageError) {
      return { ok: false, error: e.message, tab: e.tab, field: e.field, href: e.href } as Result<T>;
    }
    if (!(e instanceof FormError)) console.error('[pages]', e);
    return { ok: false, error: errorMessage(e) };
  }
}

/** A page can be in the header of every other page. */
export function refresh() {
  updateTag(SEARCH_TAG);
  updateTag(tableTag('site_content'));
  updateTag(tableTag('site_page_settings'));
  updateTag(tableTag('seo_meta'));
  updateTag(tableTag('menus'));
  updateTag(tableTag('menu_items'));
  revalidatePath('/', 'layout');
}

/** Pictures by id, with the address and size the media library has for them. */
export async function checkImages(db: Db, list: (PageImage | null)[]) {
  const ids = [...new Set(list.flatMap((i) => i?.id ?? []))];
  if (!ids.length) return;
  const rows = check(await db.from('media').select('id').in('id', ids)) as { id: string }[];
  if (rows.length < ids.length) {
    throw new PageError(
      'A picture of this page is no longer in the media library. Choose it again.',
      'content',
      'hero',
    );
  }
}
