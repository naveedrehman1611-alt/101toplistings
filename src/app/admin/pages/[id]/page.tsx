import { notFound } from 'next/navigation';
import { SiteFooter } from '@/components/site-frame';
import { BackLink } from '@/components/admin/kit';
import { PageEditor } from '@/components/admin/page-manager/page-editor';
import type { Tab } from '@/components/admin/page-manager/types';
import { EMPTY_PAGE, type PageData } from '@/lib/custom-page';
import { getPageEditorOptions, getPageToEdit } from '@/lib/page-editor-data';
import { canHoldPages } from '@/lib/site-pages';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Edit page' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TABS: Tab[] = ['content', 'faqs', 'links', 'design', 'menu', 'seo'];

export default async function EditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; in?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (id !== 'new' && !UUID.test(id)) notFound();
  const options = await getPageEditorOptions();
  const found = id === 'new' ? null : await getPageToEdit(id);
  if (id !== 'new' && !found) notFound();

  const parent = query.in ?? '';
  const start: PageData = {
    ...EMPTY_PAGE,
    ...(options.pages.some((p) => p.id === parent)
      ? { parent_id: parent, header_place: 'parent' as const }
      : canHoldPages(parent)
        ? { parent_path: parent, header_place: 'parent' as const }
        : {}),
  };
  const { data, ...stored } = found?.page ?? { data: start };
  return (
    <>
      <BackLink href="/admin/pages">Pages</BackLink>
      <PageEditor
        // Another page, or the first save of a new one, starts the editor afresh.
        key={id === 'new' ? `new-${parent}` : id}
        stored={found ? (stored as Omit<typeof found.page, 'data'>) : null}
        initial={data}
        versions={found?.versions ?? []}
        oldAddresses={found?.oldAddresses ?? []}
        options={options}
        footer={<SiteFooter preview={{ ...options, pages: options.pages }} />}
        firstTab={TABS.find((t) => t === query.tab) ?? 'content'}
        now={new Date().toISOString()}
      />
    </>
  );
}
