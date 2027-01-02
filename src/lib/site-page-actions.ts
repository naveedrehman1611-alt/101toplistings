'use server';

import { check } from './action-flow';
import { writeAudit } from './audit';
import { MAX_CONTENT_CHARS, unfinished } from './blog-content';
import { checkMedia, cleanSection } from './content/clean';
import { defaultSection } from './content/schema';
import { fillImages } from './doc-images';
import { FormError, slugify } from './form-data';
import { notifyIndexNow } from './indexnow';
import { checkLink } from './link-rules';
import { phoneSpot, placeSitePage, spotOf, type HeaderSpot, type MenuRow } from './nav-tree';
import {
  ConflictError,
  PageError,
  asEditor,
  checkImages,
  refresh,
  type Db,
  type PageTab,
  type Result,
} from './page-action';
import { addressTaken, checkLength, leadsBack, pathnameOf } from './page-address';
import { menuRows } from './page-editor-data';
import { NOINDEX_ROBOTS } from './seo';
import { writeSeo } from './seo-write';
import {
  keepOriginals,
  layoutToStore,
  parseSiteData,
  plainSettings,
  readOriginals,
  readState,
  readTables,
  sectionOf,
  siteData,
  siteSpec,
  stampOf,
  type SiteTables,
} from './site-edit-data';
import { PLAIN_SETTINGS, partWords, same, type SiteData, type SiteSpec } from './site-edit';
import { ownKeyword } from './site-keywords';
import { SITE_PAGES } from './site-pages';
import type { SiteSettings } from './site-settings';

/**
 * What Admin → Pages does to the pages that are part of the website. Texts go
 * where Admin → Content keeps them, search titles where Admin → SEO does, the
 * header link in the menus, and the rest in site_page_settings. Nothing of a page
 * is ever deleted: removing one only sends its visitors elsewhere.
 */

export type SaveSiteResult =
  | { ok: true; message: string; path: string; stamp: string; data: SiteData }
  | {
      ok: false;
      error: string;
      conflict?: boolean;
      tab?: PageTab;
      field?: string;
      href?: string;
    };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readJson(json: string): Record<string, unknown> {
  if (json.length > MAX_CONTENT_CHARS * 2) {
    throw new PageError('This page is too long to save.', 'content');
  }
  try {
    const raw: unknown = JSON.parse(json);
    if (raw && typeof raw === 'object') return raw as Record<string, unknown>;
  } catch {
    // Said below.
  }
  throw new FormError('The page could not be read. Reload it and try again.');
}

function open(route: string): SiteSpec {
  const spec = siteSpec(route);
  if (!spec) throw new FormError('Page not found.');
  return spec;
}

const nameOf = (spec: SiteSpec, s: SiteSettings | undefined) => s?.short_name || spec.name;

function refuse(spec: SiteSpec, s: SiteSettings | undefined) {
  const name = nameOf(spec, s);
  if (s?.deleted_at) throw new FormError(`“${name}” was removed. Bring it back first.`);
  if (s?.locked) throw new FormError(`“${name}” is locked. Unlock it first, then save.`);
}

const pathNow = (route: string, s: SiteSettings | undefined) => s?.path ?? route;

export async function saveSitePage(input: {
  route: string;
  /** The mark of the page this one was opened from. */
  seenAt: string;
  overwrite?: boolean;
  data: string;
}): Promise<SaveSiteResult> {
  return asEditor(async (db, user) => {
    const spec = open(String(input.route));
    const raw = readJson(String(input.data));
    const { route } = spec;
    await keepOriginals(db);
    const tables = await readTables(db);
    const settings = tables.settings.get(route);
    refuse(spec, settings);
    const path = pathNow(route, settings);
    const state = tables.stateOf(route);
    if (!input.overwrite && stampOf(state, path) !== input.seenAt) {
      throw new ConflictError('Someone else saved this page after you opened it.');
    }
    const before = siteData(spec, state, path);
    const now = parseSiteData(spec, raw);

    // ----- Everything is checked before anything is written -----

    const texts = await changedTexts(db, spec, raw, before, now);
    await checkParts(db, now);
    if (spec.hasHero) await checkImages(db, [now.hero.image, now.hero.phone]);
    if (now.header.place !== 'none' && !now.header.label) {
      throw new PageError('Write the name of the link in the header.', 'menu', 'header_label');
    }
    if (now.header.place === 'link' && !same(before.header, now.header)) {
      const { header } = await menuRows(db);
      if (!header.some((r) => !r.parent_id && pathnameOf(r.url) === now.header.under)) {
        throw new PageError(
          'The link it should stand under is no longer in the header. Choose another place.',
          'menu',
          'header_place',
        );
      }
    }
    const next = await newAddress(db, spec, tables, now.slug, user.admin);

    // ----- Writing: what may still be refused goes first -----

    const added = settingsRow(spec, now);
    const plain = same(
      added,
      settingsRow(spec, { ...now, ...plainSettings(route), parts: [] }, true),
    );
    const stored = next === route ? null : next;
    if (settings || !plain || stored) {
      if (plain && !stored && !settings?.path) {
        check(await db.from('site_page_settings').delete().eq('route', route));
      } else {
        check(
          await db.from('site_page_settings').upsert({
            route,
            ...added,
            ...(next !== path ? { path: stored } : {}),
            updated_by: user.id,
            updated_at: new Date().toISOString(),
          }),
        );
      }
    }
    const moves = next !== path ? await moveInside(db, tables, path, next) : [];

    const original = (await readOriginals(db, route)).get(route);
    for (const t of texts) {
      const spec = sectionOf(t.id)!;
      const old = state.texts[t.id];
      // Back to the words of the code, where the original had no others.
      if (!original?.texts[t.id] && t.on && same(t.data, defaultSection(spec))) {
        check(await db.from('site_content').delete().eq('key', t.id));
        await writeAudit(user.id, 'delete', 'site_content', null, { key: t.id, ...old }, null);
        continue;
      }
      const row = { key: t.id, data: t.data, is_enabled: t.on };
      check(
        await db
          .from('site_content')
          .upsert({ ...row, updated_by: user.id, updated_at: new Date().toISOString() }),
      );
      await writeAudit(
        user.id,
        old ? 'update' : 'create',
        'site_content',
        null,
        old ? { key: t.id, ...old } : null,
        row,
      );
    }

    if (spec.hasSeo && !same(before.seo, now.seo)) {
      await writeSeo(db, user.id, route, {
        title: now.seo.title || null,
        description: now.seo.description || null,
        robots: now.seo.noindex ? NOINDEX_ROBOTS : null,
        in_sitemap: now.seo.in_sitemap,
      });
    }
    if (!same(before.header, now.header)) {
      await placeLink(db, [...new Set([route, path, next])], next, before.header, now.header);
    }

    const changed = !same(before, { ...now, slug: next.slice(next.lastIndexOf('/') + 1) });
    if (changed) {
      check(
        await db.from('custom_page_versions').insert({ route, data: state, saved_by: user.id }),
      );
      await writeAudit(
        user.id,
        'update',
        'site_page',
        null,
        { route, path, seo: before.seo, header: before.header, settings: state.settings },
        { route, path: next, seo: now.seo, header: now.header, settings: added },
      );
      notifyIndexNow([...new Set([next, path, ...moves])]);
    }
    await db.from('page_previews').delete().eq('page_key', route);
    refresh();

    const after = await readTables(db);
    const saved = after.stateOf(route);
    const at = pathNow(route, after.settings.get(route));
    return {
      message: changed
        ? `Saved ${nameOf(spec, after.settings.get(route))}. The live page shows it now.`
        : 'Nothing was changed, so the page is as it was.',
      path: at,
      stamp: stampOf(saved, at),
      data: siteData(spec, saved, at),
    };
  });
}

type ChangedText = { id: string; data: Record<string, unknown>; on: boolean };

/** The texts that differ from what is saved, each checked as Admin → Content checks it. */
async function changedTexts(
  db: Db,
  spec: SiteSpec,
  raw: Record<string, unknown>,
  before: SiteData,
  now: SiteData,
): Promise<ChangedText[]> {
  const given = (raw.texts ?? {}) as Record<string, { data?: unknown } | undefined>;
  const media = new Set<string>();
  const out: ChangedText[] = [];
  for (const [id, was] of Object.entries(before.texts)) {
    const section = sectionOf(id);
    const on = now.texts[id]?.on ?? was.on;
    if (!section || !given[id]) continue;
    // As it was sent, not as it reads: too long a text is refused, not cut.
    if (same(given[id].data, was.data) && on === was.on) continue;
    const part = spec.parts.find((p) => p.texts.some((t) => t.id === id));
    let data: Record<string, unknown>;
    try {
      data = cleanSection(section, given[id].data, media);
    } catch (e) {
      if (!(e instanceof FormError)) throw e;
      throw new PageError(`${part?.label ?? section.label}: ${e.message}`, 'content', part?.key);
    }
    if (!same(data, was.data) || on !== was.on) out.push({ id, data, on });
  }
  await checkMedia(db, media);
  return out;
}

async function checkParts(db: Db, now: SiteData) {
  for (const item of now.parts) {
    if (!item.content) continue;
    const problem = unfinished(item.content, true);
    if (problem) throw new PageError(`${partWords(item)}: ${problem}`, 'content', item.key);
    await fillImages(db, item.content);
  }
}

/** What site_page_settings keeps, without the address and what only an admin may set. */
function settingsRow(spec: SiteSpec, d: SiteData, plain = false) {
  return {
    short_name: d.short_name || null,
    layout: plain ? null : layoutToStore(spec, d.parts),
    short_answer: d.short_answer.question || d.short_answer.answer ? d.short_answer : null,
    links: d.links,
    design: same(d.design, PLAIN_SETTINGS.design) ? null : d.design,
    hero_image_id: d.hero.image?.id ?? null,
    hero_phone_image_id: d.hero.phone?.id ?? null,
    hero_alt: d.hero.alt,
    hero_place: d.hero.place,
    hero_focus_x: d.hero.x,
    hero_focus_y: d.hero.y,
    hero_dark: d.hero.dark,
    // The code's own needs no copy here, and follows the code.
    focus_keyword: d.focus_keyword === ownKeyword(spec.route) ? null : d.focus_keyword,
    other_keywords: d.other_keywords,
    first_hand: d.first_hand,
    faq_schema: d.faq_schema,
  };
}

// ---------------------------------------------------------------------------
// Address
// ---------------------------------------------------------------------------

async function newAddress(
  db: Db,
  spec: SiteSpec,
  tables: SiteTables,
  typed: string,
  admin: boolean,
): Promise<string> {
  const { route } = spec;
  const path = pathNow(route, tables.settings.get(route));
  const base = path.slice(0, path.lastIndexOf('/'));
  if (`${base}/${typed}` === path) return path;
  if (spec.fixed) {
    throw new PageError(
      'The website’s own work runs at the address of this page, so it cannot change.',
      'content',
      'slug',
    );
  }
  if (!admin) {
    throw new PageError(
      'Only an admin can change the address of a website page.',
      'content',
      'slug',
    );
  }
  const slug = slugify(typed).slice(0, 80).replace(/-+$/, '');
  if (!slug) {
    throw new PageError(
      'Write the page address in English letters, such as seo-agency.',
      'content',
      'slug',
    );
  }
  const next = `${base}/${slug}`;
  if (next === path) return path;
  checkLength(next);
  const taken = await addressTaken(db, next, null, { route, path });
  if (taken) throw new PageError(taken.why, 'content', 'slug', taken.href);
  for (const p of insideAddress(tables, path)) {
    const to = next + p.path.slice(path.length);
    checkLength(to);
    const clash = await addressTaken(db, to, null, p);
    if (clash) throw new PageError(clash.why, 'content', 'slug', clash.href);
  }
  return next;
}

/** The website's pages whose address starts with this one. */
const insideAddress = (tables: SiteTables, path: string) =>
  SITE_PAGES.map((p) => ({ route: p.route, path: pathNow(p.route, tables.settings.get(p.route)) }))
    .filter((p) => p.path.startsWith(`${path}/`))
    .filter((p) => !tables.settings.get(p.route)?.deleted_at);

/** They follow it, as folders would. Pages made in the admin follow by themselves. */
async function moveInside(db: Db, tables: SiteTables, from: string, to: string) {
  const rows = insideAddress(tables, from).map((p) => {
    const path = to + p.path.slice(from.length);
    return { route: p.route, path: path === p.route ? null : path };
  });
  if (rows.length) check(await db.from('site_page_settings').upsert(rows));
  return rows.map((r) => r.path ?? r.route);
}

// ---------------------------------------------------------------------------
// Header link
// ---------------------------------------------------------------------------

/**
 * The page's own link in the header, and in the phone menu where that one goes
 * along: with the same name, or when the link comes or goes. A link taken out is
 * hidden, so that Admin → Menus still has it.
 */
async function placeLink(
  db: Db,
  addresses: string[],
  url: string,
  before: HeaderSpot,
  now: HeaderSpot,
) {
  const menus = check(
    await db.from('menus').select('id, location').in('location', ['header', 'mobile']),
  ) as { id: string; location: string }[];
  const all = check(
    await db
      .from('menu_items')
      .select('id, menu_id, label, url, sort_order, parent_id, page_id, is_visible')
      .in(
        'menu_id',
        menus.map((m) => m.id),
      )
      .order('sort_order')
      .order('id'),
  ) as (MenuRow & { menu_id: string; is_visible: boolean })[];

  for (const menu of menus) {
    const mine = all.filter((r) => r.menu_id === menu.id);
    const visible = mine.filter((r) => r.is_visible);
    const spot = menu.location === 'mobile' ? phoneSpot(visible, addresses, before, now) : now;
    if (!spot) continue;
    // A link hidden before comes back in its place instead of a second one.
    const hidden =
      spotOf(visible, addresses).place === 'none' && spot.place !== 'none'
        ? mine.find((r) => !r.is_visible && spotOf([r], addresses).place !== 'none')
        : undefined;
    const rows = hidden ? [...visible, hidden] : visible;
    const next = placeSitePage(rows, { addresses, url }, spot);
    for (const r of rows) {
      if (next.some((x) => x.id === r.id)) continue;
      // Links under it stay, each on its own.
      check(await db.from('menu_items').update({ parent_id: null }).eq('parent_id', r.id));
      check(await db.from('menu_items').update({ is_visible: false }).eq('id', r.id));
    }
    for (const r of next) {
      const row = {
        label: r.label,
        url: r.url,
        sort_order: r.sort_order,
        parent_id: r.parent_id,
        is_visible: true,
      };
      const was = rows.find((x) => x.id === r.id);
      if (!was) check(await db.from('menu_items').insert({ ...row, menu_id: menu.id }));
      else if (Object.entries(row).some(([k, v]) => was[k as keyof typeof was] !== v)) {
        check(await db.from('menu_items').update(row).eq('id', r.id));
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Lock, remove, bring back
// ---------------------------------------------------------------------------

export async function lockSitePage(
  route: string,
  locked: boolean,
): Promise<Result<{ message: string }>> {
  return asEditor(async (db, user) => {
    const spec = open(String(route));
    if (!user.admin) throw new FormError('Only an admin can lock or unlock a page.');
    await keepOriginals(db);
    const row = check(
      await db
        .from('site_page_settings')
        .upsert({ route: spec.route, locked: locked === true, updated_by: user.id })
        .select('short_name')
        .single(),
    );
    await writeAudit(
      user.id,
      'update',
      'site_page',
      null,
      { route: spec.route, locked: !locked },
      { route: spec.route, locked: locked === true },
    );
    refresh();
    const name = row?.short_name || spec.name;
    return {
      message: locked
        ? `${name} is locked. Nobody can change it until an admin unlocks it.`
        : `${name} is unlocked.`,
    };
  });
}

/** Pages that would lose the page they stand in. */
async function insidePage(db: Db, tables: SiteTables, route: string): Promise<string[]> {
  const mine = check(await db.from('custom_pages').select('title').eq('parent_path', route)) as {
    title: string;
  }[];
  return [
    ...SITE_PAGES.filter(
      (p) => p.parent === route && !tables.settings.get(p.route)?.deleted_at,
    ).map((p) => tables.settings.get(p.route)?.short_name || p.name),
    ...mine.map((p) => p.title || 'Untitled page'),
  ];
}

export async function removeSitePage(
  route: string,
  sendTo: string,
): Promise<Result<{ message: string }>> {
  return asEditor(async (db, user) => {
    const spec = open(String(route));
    if (spec.fixed) {
      throw new FormError(
        `“${spec.name}” cannot be removed: the website’s own work runs on it. You can hide its parts instead.`,
      );
    }
    if (!user.admin) throw new FormError('Only an admin can remove a website page.');
    await keepOriginals(db);
    const tables = await readTables(db);
    const settings = tables.settings.get(spec.route);
    refuse(spec, settings);
    const inside = await insidePage(db, tables, spec.route);
    if (inside.length) {
      throw new FormError(
        `There ${inside.length === 1 ? 'is 1 page' : `are ${inside.length} pages`} inside this page: ${inside
          .slice(0, 6)
          .join(
            ', ',
          )}${inside.length > 6 ? ` and ${inside.length - 6} more` : ''}. Remove or move ${inside.length === 1 ? 'it' : 'them'} first.`,
      );
    }
    const path = pathNow(spec.route, settings);
    if (!String(sendTo).trim()) throw new FormError('Choose the page its visitors go to.');
    const link = checkLink(String(sendTo), 'The page for its visitors');
    if (!link.isExternal) {
      const to = pathnameOf(link.url);
      for (const home of [spec.route, path]) {
        if (await leadsBack(db, to, home)) {
          throw new FormError(`${to} leads back to this page. Choose another one.`);
        }
      }
    }
    check(
      await db.from('site_page_settings').upsert({
        route: spec.route,
        deleted_at: new Date().toISOString(),
        redirect_to: link.url,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      }),
    );
    // Pages removed before that send their visitors here go straight to the new place.
    for (const s of tables.settings.values()) {
      if (!s.deleted_at || !s.redirect_to?.startsWith('/')) continue;
      if (![spec.route, path].includes(pathnameOf(s.redirect_to))) continue;
      check(
        await db.from('site_page_settings').update({ redirect_to: link.url }).eq('route', s.route),
      );
    }
    await writeAudit(
      user.id,
      'delete',
      'site_page',
      null,
      { route: spec.route, path },
      { route: spec.route, redirect_to: link.url },
    );
    notifyIndexNow([path]);
    refresh();
    return {
      message: `Removed ${nameOf(spec, settings)}. Its visitors go to ${link.url}. You can bring it back at any time.`,
    };
  });
}

export async function bringBackSitePage(route: string): Promise<Result<{ message: string }>> {
  return asEditor(async (db, user) => {
    const spec = open(String(route));
    if (!user.admin) throw new FormError('Only an admin can bring a page back.');
    const tables = await readTables(db);
    const settings = tables.settings.get(spec.route);
    if (!settings?.deleted_at) throw new FormError('This page is on the website already.');
    const parent = spec.parent ? tables.settings.get(spec.parent) : undefined;
    if (parent?.deleted_at) {
      throw new FormError(
        `Bring back “${nameOf(open(spec.parent!), parent)}” first: this page stands inside it.`,
      );
    }
    check(
      await db
        .from('site_page_settings')
        .update({
          deleted_at: null,
          redirect_to: null,
          updated_by: user.id,
          updated_at: new Date().toISOString(),
        })
        .eq('route', spec.route),
    );
    await writeAudit(
      user.id,
      'restore',
      'site_page',
      null,
      { route: spec.route, redirect_to: settings.redirect_to },
      { route: spec.route },
    );
    const path = pathNow(spec.route, settings);
    notifyIndexNow([path]);
    refresh();
    return { message: `${nameOf(spec, settings)} is back at ${path}.` };
  });
}

// ---------------------------------------------------------------------------
// Earlier versions and the preview
// ---------------------------------------------------------------------------

/** An earlier state, for the editor to open; nothing changes until it is saved. */
export async function readSiteVersion(
  route: string,
  versionId: string,
): Promise<Result<{ data: SiteData }>> {
  return asEditor(async (db) => {
    const spec = open(String(route));
    const row = UUID.test(versionId)
      ? check(
          await db
            .from('custom_page_versions')
            .select('data')
            .eq('id', versionId)
            .eq('route', spec.route)
            .maybeSingle(),
        )
      : null;
    if (!row) throw new FormError('That earlier version is no longer kept.');
    const { settings } = await readTables(db);
    return {
      data: siteData(spec, readState(row.data), pathNow(spec.route, settings.get(spec.route))),
    };
  });
}

/** The unsaved page, for the previews of the person editing it. */
export async function saveSitePreview(route: string, data: string): Promise<Result<object>> {
  return asEditor(async (db, user) => {
    const spec = open(String(route));
    check(
      await db.from('page_previews').upsert(
        {
          user_id: user.id,
          page_key: spec.route,
          data: parseSiteData(spec, readJson(String(data))),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,page_key' },
      ),
    );
    return {};
  });
}
