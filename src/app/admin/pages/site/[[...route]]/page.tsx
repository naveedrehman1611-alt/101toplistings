import { notFound } from 'next/navigation';
import { BackLink, PageHeader, btn, card } from '@/components/admin/kit';
import { BringBack } from '@/components/admin/page-manager/bring-back';
import { SitePageEditor } from '@/components/admin/page-manager/site-page-editor';
import type { Tab } from '@/components/admin/page-manager/types';
import { ownMetadata } from '@/components/site-routes';
import { requireRole } from '@/lib/auth';
import { getPageEditorOptions } from '@/lib/page-editor-data';
import { getSitePageToEdit } from '@/lib/site-editor-data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Edit page' };

const TABS: Tab[] = ['content', 'faqs', 'links', 'design', 'menu', 'seo'];

/** The editor of a page that is part of the website, by its route in the code. */
export default async function EditSitePage({
  params,
  searchParams,
}: {
  params: Promise<{ route?: string[] }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireRole('editor');
  const [{ route: parts = [] }, { tab }] = await Promise.all([params, searchParams]);
  const route = `/${parts.join('/')}`;
  // Before the rest: it draws on the page as the code has it, in the same render.
  const own = await ownMetadata(route);
  const [page, options] = await Promise.all([getSitePageToEdit(route), getPageEditorOptions()]);
  if (!page) notFound();

  return (
    <>
      <BackLink href="/admin/pages">Pages</BackLink>
      {page.removed ? (
        <>
          <PageHeader title={page.data.short_name || page.spec.name} description={page.path} />
          <div className={`${card} flex flex-wrap items-center gap-3 px-5 py-4 text-[13.5px]`}>
            <p className="m-0 min-w-0 flex-1">
              This page was removed. Whoever opens it goes to{' '}
              <b className="font-semibold">{page.removed}</b>. Its words and settings are kept.
            </p>
            {options.admin ? <BringBack route={route} className={btn.primary} /> : null}
          </div>
        </>
      ) : (
        <SitePageEditor
          key={route}
          page={page}
          options={options}
          own={own}
          firstTab={TABS.find((t) => t === tab) ?? 'content'}
        />
      )}
    </>
  );
}
