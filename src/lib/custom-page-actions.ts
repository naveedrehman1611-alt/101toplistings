'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { check } from './action-flow';
import { writeAudit } from './audit';
import { getCurrentUser, roleAtLeast } from './auth';
import { ContentError, MAX_CONTENT_CHARS, parseContent, unfinished } from './blog-content';
import {
  hasRatingSchema,
  pageQuestions,
  parsePage,
  readSchema,
  type PageData,
  type PageImage,
} from './custom-page';
import { PAGE_COLUMNS, pageExtras, pageFromRow, type PageRow } from './custom-pages';
import { fillImages } from './doc-images';
import { FormError, errorMessage, slugify } from './form-data';
import { notifyIndexNow } from './indexnow';
import { checkLink, checkRedirectSource } from './link-rules';
import { moveInMenu } from './menu-order';
import { placePage, type MenuRow } from './nav-tree';
import { addressTaken, checkLength, leadsBack, pathnameOf } from './page-address';
import type { BodyExtras } from '@/components/blog/post-body';
import { canHoldPages } from './site-pages';
import { SEARCH_TAG } from './supabase';
import { createClient } from './supabase-server';

/**
 * What Admin → Pages does to the pages made there. Each is a public endpoint,
 * so each checks the role itself, and answers with the outcome rather than
 * redirecting: a redirect would take the unsaved page with it.
 */

type Db = Awaited<ReturnType<typeof createClient>>;
type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Which tab the admin has to open to put the mistake right. */
export type PageTab = 'content' | 'menu' | 'seo';
class ConflictError extends FormError {}
class PageError extends FormError {
  constructor(
    message: string,
    readonly tab: PageTab,
    readonly field?: string,
    readonly href?: string,
  ) {
    super(message);
  }
}

export type SavePageResult =
  | {
      ok: true;
      id: string;
      path: string;
      status: 'draft' | 'published';
      savedAt: string;
      message: string;
      /** Saved, but worth a look. */
      notes: string[];
    }
  | {
      ok: false;
      error: string;
      conflict?: boolean;
      tab?: PageTab;
      field?: string;
      /** The page that stands in the way. */
      href?: string;
    };

async function asEditor<T>(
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
function refresh() {
  updateTag(SEARCH_TAG);
  revalidatePath('/', 'layout');
}

async function rowOf(db: Db, id: string): Promise<PageRow | null> {
  return check(
    await db.from('custom_pages').select(PAGE_COLUMNS).eq('id', id).maybeSingle(),
  ) as unknown as PageRow | null;
}

function readData(json: string): PageData {
  if (json.length > MAX_CONTENT_CHARS * 1.2) {
    throw new PageError(
      'This page is too long to save. Make a second page of a part of it.',
      'content',
    );
  }
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new FormError('The page could not be read. Reload it and try again.');
  }
  return parsePage(raw);
}

/** Pictures by id, with the address and size the media library has for them. */
async function checkImages(db: Db, list: (PageImage | null)[]) {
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

async function basePath(db: Db, p: PageData): Promise<string> {
  if (p.parent_id) {
    const parent = check(
      await db.from('custom_pages').select('path').eq('id', p.parent_id).maybeSingle(),
    );
    if (!parent) {
      throw new PageError('The main page was deleted. Choose another place.', 'content', 'place');
    }
    return parent.path;
  }
  if (!p.parent_path) return '';
  if (!canHoldPages(p.parent_path)) {
    throw new PageError('A page cannot be made inside that page.', 'content', 'place');
  }
  const moved = check(
    await db.from('site_page_settings').select('path').eq('route', p.parent_path).maybeSingle(),
  );
  return moved?.path ?? p.parent_path;
}

export async function savePage(input: {
  id: string | null;
  /** updated_at of the page this one was opened from. */
  seenAt: string;
  overwrite?: boolean;
  /** "save" leaves the page as it is: a draft stays one, a live page stays live. */
  intent: 'save' | 'publish' | 'draft';
  data: string;
}): Promise<SavePageResult> {
  return asEditor(async (db, user) => {
    const id = input.id && UUID.test(input.id) ? input.id : null;
    const p = readData(String(input.data));
    const before = id ? await rowOf(db, id) : null;
    if (id && !before) {
      throw new FormError('This page has been deleted. Copy your text before leaving.');
    }
    const conflict = 'Someone else saved this page after you opened it.';
    if (before && !input.overwrite && before.updated_at !== input.seenAt) {
      throw new ConflictError(conflict);
    }
    const publish =
      input.intent === 'publish' || (input.intent === 'save' && before?.status === 'published');

    if (publish && !p.title) {
      throw new PageError('Give the page a title before publishing it.', 'content', 'title');
    }
    const problem = unfinished(p.content, true);
    if (problem) throw new PageError(problem, 'content');
    await fillImages(db, p.content);
    await checkImages(db, [p.hero.image, p.hero.phone, p.og_image]);

    // The address: its own words, else the title's; a draft may have neither yet.
    // Once visitors know a page, its address changes only when it is written.
    let slug = p.slug || (before?.published_at ? '' : slugify(p.title));
    if (!slug && (p.title || before?.published_at)) {
      throw new PageError(
        'Write the page address in English letters, such as restaurants-directory.',
        'content',
        'slug',
      );
    }
    if (!slug) slug = `new-page-${Date.now().toString(36)}`;
    slug = slug.slice(0, 80).replace(/-+$/, '');
    const path = `${await basePath(db, p)}/${slug}`;
    checkLength(path);
    if (path !== before?.path) {
      const taken = await addressTaken(db, path, id);
      if (taken) throw new PageError(taken.why, 'content', 'slug', taken.href);
    }

    let redirectTo: string | null = null;
    if (p.redirect_to) {
      const link = checkLink(p.redirect_to, 'The address in “Send this page elsewhere”');
      redirectTo = link.url;
      if (!link.isExternal) {
        const to = pathnameOf(link.url);
        if (to === path || (await leadsBack(db, to, path)) || to === before?.path) {
          throw new PageError(
            `${link.url} leads back to this page, so visitors would go round for ever.`,
            'menu',
            'redirect',
          );
        }
      }
    }

    const schema = readSchema(p.schema_custom);
    const now = new Date().toISOString();
    const row = {
      slug,
      parent_id: p.parent_id || null,
      parent_path: p.parent_path || null,
      show_on_parent: p.show_on_parent,
      title: p.title,
      kind: p.kind,
      content: p.content,
      short_answer: p.short_answer.question || p.short_answer.answer ? p.short_answer : null,
      links: p.links,
      focus_keyword: p.focus_keyword || null,
      other_keywords: p.other_keywords,
      first_hand: p.first_hand,
      faq_schema: p.faq_schema,
      seo_title: p.seo_title || null,
      seo_description: p.seo_description || null,
      og_image_id: p.og_image?.id ?? null,
      noindex: p.noindex,
      design: p.design,
      header_place: p.header_place,
      header_label: p.header_label || null,
      footer_place: p.footer_place || null,
      hero_image_id: p.hero.image?.id ?? null,
      hero_phone_image_id: p.hero.phone?.id ?? null,
      hero_alt: p.hero.alt,
      hero_place: p.hero.place,
      hero_focus_x: p.hero.x,
      hero_focus_y: p.hero.y,
      hero_dark: p.hero.dark,
      schema_type: p.schema_type,
      // JSON that does not read yet is kept as the text it is, and left off the page.
      schema_custom:
        'error' in schema
          ? p.schema_custom
          : schema.data.length
            ? schema.data.length === 1
              ? schema.data[0]
              : schema.data
            : null,
      redirect_to: redirectTo,
      redirect_code: p.redirect_code,
      status: publish ? 'published' : 'draft',
      updated_by: user.id,
      updated_at: now,
    };

    let after: { id: string; path: string; updated_at: string };
    if (before) {
      const old = { ...pageFromRow(before), header_under: await linkAbove(db, before.id) };
      let update = db.from('custom_pages').update(row).eq('id', before.id);
      // The same check in the write itself, for two saves at the same moment.
      if (!input.overwrite) update = update.eq('updated_at', before.updated_at);
      const saved = check(await update.select('id, path, updated_at').maybeSingle());
      if (!saved) throw new ConflictError(conflict);
      after = saved;
      if (JSON.stringify(old) !== JSON.stringify(p)) {
        check(
          await db
            .from('custom_page_versions')
            .insert({ page_id: before.id, data: old, saved_by: before.updated_by ?? user.id }),
        );
      }
    } else {
      after = check(
        await db
          .from('custom_pages')
          .insert({ ...row, created_by: user.id })
          .select('id, path, updated_at')
          .single(),
      )!;
    }

    await placeInMenus(db, { ...p, id: after.id, path: after.path });
    await db.from('page_previews').delete().in('page_key', [after.id, 'new']);
    await writeAudit(
      user.id,
      before ? 'update' : 'create',
      'custom_page',
      after.id,
      before ? { ...before, hero: undefined, hero_phone: undefined, og: undefined } : null,
      { ...row, path: after.path },
    );
    if (publish || before?.status === 'published') {
      notifyIndexNow([after.path, ...(before && before.path !== after.path ? [before.path] : [])]);
    }
    refresh();

    const notes: string[] = [];
    if ('error' in schema) {
      notes.push(`Your own schema was kept but left off the page. ${schema.error}`);
    } else if (hasRatingSchema(p.schema_custom)) {
      notes.push(
        'Your own schema has a review or a rating in it. Google allows that only for real reviews that visitors can read on the page.',
      );
    }
    const asked = p.content.content.flatMap((b) =>
      b.type === 'faq' ? ((b.attrs?.items as { question: string; answer: string }[]) ?? []) : [],
    ).length;
    const shown =
      pageQuestions({ ...p, content: { ...p.content } }).length -
      (p.short_answer.question && p.short_answer.answer ? 1 : 0);
    const hidden = p.content.content.some((b) => b.type === 'faq' && b.attrs?.hidden === true);
    if (asked > shown && !hidden) {
      notes.push(
        `${asked - shown} question(s) have no answer or no question yet. They are kept here and left off the page.`,
      );
    }
    const title = p.title || 'the page';
    return {
      id: after.id,
      path: after.path,
      status: row.status as 'draft' | 'published',
      savedAt: after.updated_at,
      notes,
      message:
        publish && before?.status !== 'published'
          ? `${title} is live at ${after.path}.`
          : input.intent === 'draft' && before?.status === 'published'
            ? `${title} is a draft again. Visitors no longer see it.`
            : publish
              ? `Saved ${title}. The changes are live.`
              : `Saved ${title} as a draft.`,
    };
  });
}

/** The header link a page stands under, or "". */
async function linkAbove(db: Db, pageId: string): Promise<string> {
  const row = check(
    await db
      .from('menu_items')
      .select('parent_id, menus!inner(location)')
      .eq('page_id', pageId)
      .eq('menus.location', 'header')
      .maybeSingle(),
  );
  return row?.parent_id ?? '';
}

/** The page's own link in the header and the phone menu, where its settings put it. */
async function placeInMenus(db: Db, page: PageData & { id: string; path: string }) {
  const menus = check(
    await db.from('menus').select('id, location').in('location', ['header', 'mobile']),
  ) as { id: string; location: string }[];
  const all = check(
    await db
      .from('menu_items')
      .select('id, menu_id, label, url, sort_order, parent_id, page_id')
      .in(
        'menu_id',
        menus.map((m) => m.id),
      ),
  ) as (MenuRow & { menu_id: string })[];
  // Chosen from the header's links; the phone menu has the same address or shows it on its own.
  const under = all.find((r) => r.id === page.header_under)?.url ?? null;

  for (const menu of menus) {
    const rows = all.filter((r) => r.menu_id === menu.id);
    const next = placePage(rows, { ...page, header_label: page.header_label || null }, under);
    const old = rows.find((r) => r.page_id === page.id);
    const now = next.find((r) => r.page_id === page.id);
    if (old && !now) {
      // Links someone put under it would go with the row.
      check(await db.from('menu_items').update({ parent_id: null }).eq('parent_id', old.id));
      check(await db.from('menu_items').delete().eq('id', old.id));
    }
    for (const r of next) {
      const was = rows.find((x) => x.id === r.id);
      const row = {
        label: r.label,
        url: r.url,
        sort_order: r.sort_order,
        parent_id: r.parent_id,
      };
      if (!r.id) {
        check(await db.from('menu_items').insert({ ...row, menu_id: menu.id, page_id: page.id }));
      } else if (
        was &&
        (was.label !== r.label ||
          was.url !== r.url ||
          was.sort_order !== r.sort_order ||
          was.parent_id !== r.parent_id)
      ) {
        check(await db.from('menu_items').update(row).eq('id', r.id));
      }
    }
  }
}

/** `sendTo` keeps the visitors of a page that was live. */
export async function deletePage(id: string, sendTo: string): Promise<Result<{ message: string }>> {
  return asEditor(async (db, user) => {
    const before = UUID.test(id) ? await rowOf(db, id) : null;
    if (!before) throw new FormError('Page not found. It may already be deleted.');
    let to: string | null = null;
    if (sendTo.trim() && before.published_at) {
      to = checkLink(sendTo, 'The address for its visitors').url;
      if (to.startsWith('/') && (await leadsBack(db, pathnameOf(to), before.path))) {
        throw new FormError(`${to} leads back to this page. Choose another one.`);
      }
    }
    for (const r of check(await db.from('menu_items').select('id').eq('page_id', id)) as {
      id: string;
    }[]) {
      check(await db.from('menu_items').update({ parent_id: null }).eq('parent_id', r.id));
    }
    check(await db.from('custom_pages').delete().eq('id', id));
    if (to) {
      // Old addresses of the page go straight to the new place too.
      check(await db.from('redirects').update({ destination: to }).eq('destination', before.path));
      check(
        await db
          .from('redirects')
          .upsert(
            { source: before.path, destination: to, status_code: 301 },
            { onConflict: 'source' },
          ),
      );
    }
    await db.from('page_previews').delete().eq('page_key', id);
    await writeAudit(user.id, 'delete', 'custom_page', id, before, null);
    if (before.status === 'published') notifyIndexNow([before.path]);
    refresh();
    return { message: `Deleted ${before.title || 'the page'}.` };
  });
}

/** A draft with everything of the page except its place in the menus. */
export async function copyPage(id: string): Promise<Result<{ id: string }>> {
  return asEditor(async (db, user) => {
    const row = UUID.test(id) ? await rowOf(db, id) : null;
    if (!row) throw new FormError('Page not found.');
    const { path } = row;
    const skip = new Set(['id', 'path', 'created_at', 'published_at', 'hero', 'hero_phone', 'og']);
    const rest = Object.fromEntries(Object.entries(row).filter(([k]) => !skip.has(k)));
    const base = path.slice(0, path.lastIndexOf('/'));
    const own = path.slice(path.lastIndexOf('/') + 1).slice(0, 70);
    let slug = `${own}-copy`;
    for (let i = 2; i < 50 && (await addressTaken(db, `${base}/${slug}`, null)); i++) {
      slug = `${own}-copy-${i}`;
    }
    const after = check(
      await db
        .from('custom_pages')
        .insert({
          ...rest,
          slug,
          title: `Copy of ${row.title || 'untitled page'}`.slice(0, 200),
          status: 'draft',
          header_place: 'none',
          footer_place: null,
          redirect_to: null,
          created_by: user.id,
          updated_by: user.id,
          updated_at: new Date().toISOString(),
        })
        .select('id')
        .single(),
    )!;
    await writeAudit(user.id, 'create', 'custom_page', after.id, null, { copied_from: id });
    refresh();
    return { id: after.id };
  });
}

/** An earlier state of a page, for the editor to open; nothing changes until it is saved. */
export async function readVersion(versionId: string): Promise<Result<{ data: PageData }>> {
  return asEditor(async (db) => {
    const row = UUID.test(versionId)
      ? check(
          await db.from('custom_page_versions').select('data').eq('id', versionId).maybeSingle(),
        )
      : null;
    if (!row) throw new FormError('That earlier version is no longer kept.');
    return { data: parsePage(row.data) };
  });
}

/** The unsaved page, for the full preview of the person looking at it. */
export async function savePreview(key: string, data: string): Promise<Result<object>> {
  return asEditor(async (db, user) => {
    if (key !== 'new' && !UUID.test(key)) throw new FormError('Page not found.');
    const p = readData(data);
    check(
      await db
        .from('page_previews')
        .upsert(
          { user_id: user.id, page_key: key, data: p, updated_at: new Date().toISOString() },
          { onConflict: 'user_id,page_key' },
        ),
    );
    return {};
  });
}

/** Takes the copy away once the preview is closed. */
export async function closePreview(key: string): Promise<Result<object>> {
  return asEditor(async (db) => {
    check(await db.from('page_previews').delete().eq('page_key', key));
    return {};
  });
}

/** Live businesses, prices and listings for the blocks in the preview beside the editor. */
export async function previewExtras(
  content: string,
): Promise<Result<{ extras: Pick<BodyExtras, 'listings' | 'businesses' | 'prices'> }>> {
  return asEditor(async () => {
    const { listings, businesses, prices } = await pageExtras(parseContent(content), []);
    return { extras: { listings, businesses, prices } };
  });
}

export type OldAddress = { id: string; source: string; hits: number };

/** An address that opens this page from now on. It is a rule in Redirects like any other. */
export async function addOldAddress(
  pageId: string,
  raw: string,
): Promise<Result<{ address: OldAddress }>> {
  return asEditor(async (db, user) => {
    if (!user.admin) throw new FormError('Only an admin can add an old address.');
    const page = UUID.test(pageId)
      ? check(await db.from('custom_pages').select('path').eq('id', pageId).maybeSingle())
      : null;
    if (!page) throw new FormError('Save the page first.');
    // A whole address of this site pasted from the browser is fine too.
    const typed = raw.trim().replace(/^https?:\/\/(?:www\.)?rankyousite\.com(?=\/|$)/i, '') || '/';
    const source = checkRedirectSource(typed.startsWith('/') ? typed : `/${typed}`);
    if (source === page.path) throw new FormError('That is the address of this page already.');
    const taken = await addressTaken(db, source, null);
    if (taken) throw new FormError(taken.why);
    const row = check(
      await db
        .from('redirects')
        .insert({ source, destination: page.path, status_code: 301 })
        .select('id, source, hits')
        .single(),
    ) as OldAddress;
    await writeAudit(user.id, 'create', 'redirect', row.id, null, {
      source,
      destination: page.path,
    });
    refresh();
    return { address: row };
  });
}

export async function removeOldAddress(redirectId: string): Promise<Result<object>> {
  return asEditor(async (db, user) => {
    if (!user.admin) throw new FormError('Only an admin can remove an old address.');
    const before = UUID.test(redirectId)
      ? check(await db.from('redirects').select('*').eq('id', redirectId).maybeSingle())
      : null;
    if (!before) throw new FormError('That address is already gone.');
    check(await db.from('redirects').delete().eq('id', redirectId));
    await writeAudit(user.id, 'delete', 'redirect', redirectId, before, null);
    refresh();
    return {};
  });
}

/** Moves a link of the header at once; the page being edited is not saved by it. */
export async function moveHeaderLink(
  itemId: string,
  direction: 'up' | 'down',
): Promise<Result<{ message: string }>> {
  return asEditor(async (db, user) => {
    if (!UUID.test(itemId) || !['up', 'down'].includes(direction)) {
      throw new FormError('Nothing selected.');
    }
    const message = await moveInMenu(db, user.id, itemId, direction, true);
    refresh();
    return { message };
  });
}
