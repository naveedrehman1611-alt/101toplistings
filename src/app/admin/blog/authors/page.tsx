import { createClient } from '@/lib/supabase-server';
import { requireRole } from '@/lib/auth';
import { deleteBlogAuthor, saveBlogAuthor } from '@/lib/blog-actions';
import type { EditorImage } from '@/lib/blog-editor-actions';
import { mediaUrl } from '@/lib/media';
import {
  CellText,
  FormField,
  PageHeader,
  Pill,
  SwitchField,
  btn,
  inputCls,
  rowAct,
  textareaCls,
} from '@/components/admin/kit';
import { DataTable, type TableRow } from '@/components/admin/data-table';
import { ConfirmButton, ModalForm } from '@/components/admin/dialog';
import { BLOG_TABS } from '@/components/admin/blog-tabs';
import { ImageField } from '@/components/admin/blog-editor/image-field';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Blog authors' };

type Row = {
  id: string;
  name: string;
  role: string | null;
  bio: string | null;
  profile_url: string | null;
  is_active: boolean;
  photo: (Omit<EditorImage, 'url' | 'alt'> & { alt: string | null }) | null;
};

function Fields({ a }: { a?: Row }) {
  const k = a?.id ?? 'new';
  return (
    <>
      {a ? <input type="hidden" name="id" value={a.id} /> : null}
      <FormField label="Name" htmlFor={`an-${k}`} required>
        <input
          id={`an-${k}`}
          name="name"
          required
          maxLength={120}
          defaultValue={a?.name}
          className={inputCls}
        />
      </FormField>
      <FormField label="Role" htmlFor={`ar-${k}`} help="Such as “SEO Specialist”.">
        <input
          id={`ar-${k}`}
          name="role"
          maxLength={120}
          defaultValue={a?.role ?? ''}
          className={inputCls}
        />
      </FormField>
      <FormField label="Bio" htmlFor={`ab-${k}`} help="Shown in the box under the article.">
        <textarea
          id={`ab-${k}`}
          name="bio"
          rows={3}
          maxLength={600}
          defaultValue={a?.bio ?? ''}
          className={textareaCls}
        />
      </FormField>
      <FormField label="Photo">
        <ImageField
          name="photo_id"
          initial={
            a?.photo ? { ...a.photo, alt: a.photo.alt ?? '', url: mediaUrl(a.photo.path) } : null
          }
          title="Author photo"
          empty="Choose a photo"
          shape={1}
          round
        />
      </FormField>
      <FormField label="Profile link" htmlFor={`al-${k}`}>
        <input
          id={`al-${k}`}
          name="profile_url"
          type="url"
          defaultValue={a?.profile_url ?? ''}
          placeholder="https://"
          className={inputCls}
        />
      </FormField>
      <SwitchField
        name="is_active"
        label="Active"
        defaultChecked={a?.is_active ?? true}
        help="Off takes the name out of the list for new posts. Posts that have it keep it."
      />
    </>
  );
}

export default async function AdminBlogAuthors() {
  await requireRole('editor');
  const supabase = await createClient();
  const [{ data }, { data: posts }] = await Promise.all([
    supabase
      .from('blog_authors')
      .select(
        'id, name, role, bio, profile_url, is_active, ' +
          'photo:media!blog_authors_photo_id_fkey(id, path, alt, width, height)',
      )
      .order('name'),
    supabase.from('blog_posts').select('byline_author_id').not('byline_author_id', 'is', null),
  ]);
  const authors = (data ?? []) as unknown as Row[];
  const count = new Map<string, number>();
  for (const p of posts ?? []) {
    const id = p.byline_author_id as string;
    count.set(id, (count.get(id) ?? 0) + 1);
  }

  const rows: TableRow[] = authors.map((a) => {
    const n = count.get(a.id) ?? 0;
    return {
      id: a.id,
      search: `${a.name} ${a.role ?? ''}`,
      sort: { name: a.name, count: n, status: a.is_active ? 'Active' : 'Not active' },
      cells: [
        <CellText key="n" bold sub={a.role ?? undefined}>
          {a.name}
        </CellText>,
        <CellText key="c">{n}</CellText>,
        <Pill key="s" tone={a.is_active ? 'published' : 'draft'}>
          {a.is_active ? 'Active' : 'Not active'}
        </Pill>,
      ],
      actions: (
        <>
          <ModalForm
            trigger="Edit"
            triggerClassName={rowAct.base}
            title={`Edit ${a.name}`}
            action={saveBlogAuthor}
            ok="Save"
          >
            <Fields a={a} />
          </ModalForm>
          <form action={deleteBlogAuthor}>
            <input type="hidden" name="id" value={a.id} />
            <ConfirmButton
              className={rowAct.bad}
              title={`Delete ${a.name}?`}
              body={
                n
                  ? `They are the author of ${n} post(s); choose another author there first.`
                  : 'This can’t be undone.'
              }
              ok="Delete"
              danger
            >
              Delete
            </ConfirmButton>
          </form>
        </>
      ),
    };
  });

  return (
    <>
      <PageHeader
        title="Blog"
        description="The people named as writers of posts. A post without one shows the founder from the About page."
      >
        <ModalForm
          trigger="Add author"
          triggerClassName={btn.primary}
          title="Add author"
          action={saveBlogAuthor}
          ok="Add"
        >
          <Fields />
        </ModalForm>
      </PageHeader>
      <DataTable
        tabs={BLOG_TABS('authors')}
        columns={[
          { key: 'name', label: 'Author', width: 'minmax(200px,2fr)' },
          { key: 'count', label: 'Posts', width: '120px' },
          { key: 'status', label: 'Status', width: '140px' },
        ]}
        rows={rows}
        searchPlaceholder="Search authors…"
        actionsWidth="140px"
        emptyText="No authors yet."
      />
    </>
  );
}
