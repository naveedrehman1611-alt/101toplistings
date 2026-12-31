import { notFound } from 'next/navigation';
import { CustomPageBody } from '@/components/custom-page-route';
import { SiteFooter, SiteHeader } from '@/components/site-frame';
import { getCurrentUser, roleAtLeast } from '@/lib/auth';
import { parsePage } from '@/lib/custom-page';
import { placePage, type MenuRow } from '@/lib/nav-tree';
import { allPages, getPageToEdit, menuRows } from '@/lib/page-editor-data';
import { withPage } from '@/lib/page-tree';
import { getMoves } from '@/lib/site-settings';
import { createClient } from '@/lib/supabase-server';
import { PreviewLinks } from './preview-links';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Preview',
  robots: { index: false, follow: false },
};

const KEY = /^(?:new|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/**
 * A page of the website as it will be, for whoever is editing it. `with` is the
 * page open in the editor: it is shown with its unsaved changes, here and in the
 * header, and every other page as it is saved, drafts too. Everyone else gets a
 * 404. No Draft Mode is needed: the page reads its own data without the cache.
 */
export default async function PagePreview({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ with?: string }>;
}) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  if (!user || !roleAtLeast(user.role, 'editor') || !KEY.test(id)) notFound();
  const editing = query.with && KEY.test(query.with) ? query.with : '';

  const db = await createClient();
  const [saved, menus, unsaved, moves] = await Promise.all([
    allPages(db),
    menuRows(db),
    editing
      ? db.from('page_previews').select('data').eq('page_key', editing).maybeSingle()
      : Promise.resolve({ data: null }),
    getMoves(),
  ]);
  const draft = unsaved.data ? parsePage(unsaved.data.data) : null;
  const status = saved.find((p) => p.id === editing)?.status ?? 'draft';
  const open = draft && { ...draft, slug: draft.slug || 'new-page' };
  const pages = open ? withPage(saved, editing, open, status, moves) : saved;

  const item = open && pages.find((p) => p.id === editing);
  const under = menus.header.find((r) => r.id === open?.header_under)?.url ?? null;
  const place = (rows: MenuRow[]) => (item ? placePage(rows, item, under) : rows);
  const frame = { header: place(menus.header), mobile: place(menus.mobile), pages };

  const listed = pages.find((p) => p.id === id);
  const data = id === editing ? open : ((await getPageToEdit(id))?.page.data ?? null);
  if (!listed || !data) notFound();

  return (
    <>
      <PreviewLinks
        pages={Object.fromEntries(
          pages.map((p) => [p.path, `/page-preview/${p.id}${editing ? `?with=${editing}` : ''}`]),
        )}
      />
      {data.design.menu ? <SiteHeader preview={frame} /> : null}
      <CustomPageBody
        preview
        page={{
          id,
          path: listed.path,
          data,
          updated_at: listed.updated_at,
          published_at: null,
        }}
        pages={pages}
      />
      {data.design.footer ? <SiteFooter preview={frame} /> : null}
    </>
  );
}
