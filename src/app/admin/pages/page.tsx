import Link from 'next/link';
import { PageHeader } from '@/components/admin/kit';
import { PageList, type ListRow } from '@/components/admin/page-manager/page-list';
import { requireRole, roleAtLeast } from '@/lib/auth';
import { allPages } from '@/lib/page-editor-data';
import type { PageListItem } from '@/lib/page-tree';
import { siteList, type SiteListItem } from '@/lib/site-editor-data';
import { canHoldPages, editSitePage } from '@/lib/site-pages';
import { createClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Pages' };

/** Every page as a tree: the ones made here first, then the website's own. */
function treeRows(pages: PageListItem[], website: SiteListItem[]): ListRow[] {
  const mine = (p: PageListItem, depth: number): ListRow[] => [
    {
      key: p.id,
      title: p.title || 'Untitled page',
      path: p.path,
      depth,
      kind: 'mine',
      status: p.status,
      edit: `/admin/pages/${p.id}`,
      inside: p.id,
      notes: [
        ...(p.redirect_to ? [`opens ${p.redirect_to}`] : []),
        ...(p.noindex ? ['not in Google'] : []),
      ],
    },
    ...pages.filter((c) => c.parent_id === p.id).flatMap((c) => mine(c, depth + 1)),
  ];
  const site = (parent: string | null, depth: number): ListRow[] =>
    website
      .filter((s) => s.parent === parent)
      .flatMap((s) => [
        {
          key: s.route,
          title: s.name,
          path: s.path,
          depth,
          kind: 'site' as const,
          status: null,
          edit: editSitePage(s.route),
          inside: canHoldPages(s.route) && !s.removed ? s.route : null,
          notes: [
            ...(s.removed ? [`opens ${s.removed}`] : []),
            ...(s.noindex ? ['not in Google'] : []),
          ],
          changes: s.changes,
          locked: s.locked,
          removed: s.removed,
        },
        // Pages made inside one of the website's pages come before its own long list.
        ...pages.filter((p) => p.parent_path === s.route).flatMap((p) => mine(p, depth + 1)),
        ...site(s.route, depth + 1),
      ]);
  return [
    ...pages.filter((p) => !p.parent_id && !p.parent_path).flatMap((p) => mine(p, 0)),
    ...site(null, 0),
  ];
}

export default async function AdminPages() {
  const user = await requireRole('editor');
  const db = await createClient();
  const [pages, website] = await Promise.all([allPages(db), siteList(db)]);
  return (
    <>
      <PageHeader
        title="Pages"
        description="Every page of the website. Make a new one, or open any page to change its words, pictures, parts, menu link and Google texts. A page made inside another one stands under it, here and in the header."
        actions={[{ label: '+ New page', href: '/admin/pages/new', primary: true }]}
      />
      <PageList rows={treeRows(pages, website)} admin={roleAtLeast(user.role, 'admin')} />
      <p className="m-0 text-[12.5px] text-[#64748B]">
        The old list of page sections and headings is under{' '}
        <Link href="/admin/pages/sections" className="font-semibold text-[#1884E7]">
          Old sections
        </Link>
        .
      </p>
    </>
  );
}
