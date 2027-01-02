import Link from 'next/link';
import { createClient } from '@/lib/supabase-server';
import { requireRole } from '@/lib/auth';
import { deleteProject, moveProject, toggleProject } from '@/lib/project-actions';
import { DataTable, type TableRow } from '@/components/admin/data-table';
import { ConfirmButton } from '@/components/admin/dialog';
import { CellText, ErrorNotice, PageHeader, SwitchSubmit, rowAct } from '@/components/admin/kit';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Projects' };

type Row = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  on_web: boolean;
  on_seo: boolean;
  on_about: boolean;
  is_published: boolean;
};

function Move({ id, direction, disabled }: { id: string; direction: string; disabled: boolean }) {
  return (
    <form action={moveProject}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="direction" value={direction} />
      <button
        type="submit"
        disabled={disabled}
        aria-label={`Move ${direction}`}
        className={`${rowAct.base} disabled:opacity-40`}
      >
        {direction === 'up' ? '↑' : '↓'}
      </button>
    </form>
  );
}

export default async function AdminProjects() {
  await requireRole('editor');
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('projects')
    .select('id, slug, name, summary, on_web, on_seo, on_about, is_published')
    .order('sort_order')
    .order('created_at', { ascending: false });
  const items = (data ?? []) as Row[];

  const rows: TableRow[] = items.map((p, i) => ({
    id: p.id,
    search: [p.name, p.slug, p.summary].join(' '),
    cells: [
      <CellText key="n" bold sub={`/projects/${p.slug}`}>
        {p.name}
      </CellText>,
      <CellText key="w">
        {[
          'Projects page',
          p.on_about && 'About',
          p.on_web && 'Web development',
          p.on_seo && 'SEO services',
        ]
          .filter(Boolean)
          .join(', ')}
      </CellText>,
      <form key="p" action={toggleProject}>
        <input type="hidden" name="id" value={p.id} />
        <input type="hidden" name="show" value={p.is_published ? 'no' : 'yes'} />
        <SwitchSubmit on={p.is_published} label={`Show ${p.name} on the website`} />
      </form>,
    ],
    actions: (
      <>
        <Move id={p.id} direction="up" disabled={i === 0} />
        <Move id={p.id} direction="down" disabled={i === items.length - 1} />
        <Link href={`/admin/projects/${p.id}`} className={`${rowAct.base} hover:no-underline`}>
          Edit
        </Link>
        <form action={deleteProject}>
          <input type="hidden" name="id" value={p.id} />
          <ConfirmButton
            className={rowAct.bad}
            title={`Delete ${p.name}?`}
            body="This can’t be undone. To take it off the website for now, switch it off instead."
            ok="Delete"
            danger
          >
            Delete
          </ConfirmButton>
        </form>
      </>
    ),
  }));

  return (
    <>
      <PageHeader
        title="Projects"
        description="Work you completed for clients. Each project has its own page, and you choose where else its card is shown."
        actions={[
          { label: 'Edit headings', href: '/admin/content?page=projects' },
          { label: 'Add project', href: '/admin/projects/new', primary: true },
        ]}
      />
      {error ? (
        <ErrorNotice>
          Could not read the projects: {error.message}. Has migration 0041 been applied?
        </ErrorNotice>
      ) : null}
      <DataTable
        columns={[
          { key: 'name', label: 'Project', width: 'minmax(180px,1.4fr)' },
          { key: 'where', label: 'Shown on', width: 'minmax(180px,1.4fr)' },
          { key: 'shown', label: 'Shown', width: '80px' },
        ]}
        rows={rows}
        searchPlaceholder="Search projects…"
        actionsWidth="250px"
        emptyText="No projects yet."
      />
    </>
  );
}
