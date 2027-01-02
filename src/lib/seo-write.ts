import 'server-only';
import { check } from './action-flow';
import { writeAudit } from './audit';
import type { Db } from './page-action';

/**
 * The title, description and search settings somebody gave a page of the
 * website: used by Admin → SEO and by the page editor. A row that overrides
 * nothing is removed, so the table only ever holds real overrides and "no row"
 * keeps meaning "the page's own".
 */
export async function writeSeo(
  db: Db,
  userId: string,
  route: string,
  seo: {
    title: string | null;
    description: string | null;
    robots: string | null;
    in_sitemap: boolean;
  },
): Promise<'saved' | 'default' | 'same'> {
  const row = { ...seo, updated_at: new Date().toISOString() };
  const before = check(await db.from('seo_meta').select('*').eq('route', route).maybeSingle());
  const plain = !row.title && !row.description && !row.robots && row.in_sitemap;
  if (plain && !before) return 'same';

  // Nothing here sets these three, but a row that has one is worth keeping.
  const more =
    before &&
    (before.og_image_id || before.canonical || Object.keys(before.schema_overrides ?? {}).length);
  if (before && plain && !more) {
    check(await db.from('seo_meta').delete().eq('id', before.id));
    await writeAudit(userId, 'delete', 'seo_meta', before.id, before, null);
    return 'default';
  }
  // Updated or inserted by hand: the route index is partial (where route is
  // not null), which PostgREST's upsert cannot target.
  const after = check(
    before
      ? await db.from('seo_meta').update(row).eq('id', before.id).select('*').single()
      : await db
          .from('seo_meta')
          .insert({ ...row, route })
          .select('*')
          .single(),
  )!;
  await writeAudit(userId, before ? 'update' : 'create', 'seo_meta', after.id, before, after);
  return plain ? 'default' : 'saved';
}
