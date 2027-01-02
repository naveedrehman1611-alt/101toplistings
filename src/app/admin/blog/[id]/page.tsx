import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { deleteBlogPost, saveBlogPost } from '@/lib/blog-actions';
import { getEditorOptions, getPostToEdit } from '@/lib/blog-editor-data';
import { BackLink, Pill, btn } from '@/components/admin/kit';
import { ConfirmButton } from '@/components/admin/dialog';
import { PostEditor } from '@/components/admin/post-editor';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Edit post' };

export default async function EditBlogPost({ params }: { params: Promise<{ id: string }> }) {
  await requireRole('editor');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const found = await getPostToEdit(id);
  if (!found) notFound();
  const { post: p, article } = found;
  const options = await getEditorOptions(p.byline_author_id);
  const category = options.categories.find((c) => c.id === p.category_id)?.name;

  return (
    <>
      <div className="flex flex-col gap-2.5">
        <BackLink href="/admin/blog">All posts</BackLink>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display m-0 text-2xl font-bold text-[#062347]">{p.title}</h1>
          <Pill tone={p.is_published ? 'published' : 'draft'}>
            {p.is_published ? 'Published' : 'Draft'}
          </Pill>
          <div className="ml-auto flex gap-2">
            {p.is_published ? (
              <a
                href={`/blog/${p.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`${btn.secondary} hover:no-underline`}
              >
                View on site ↗
              </a>
            ) : null}
            <form action={deleteBlogPost}>
              <input type="hidden" name="id" value={p.id} />
              <ConfirmButton
                className={btn.dangerGhost}
                title="Delete this post permanently?"
                body="This can’t be undone. Unpublish it instead to keep it as a draft."
                ok="Delete permanently"
                danger
              >
                Delete
              </ConfirmButton>
            </form>
          </div>
        </div>
        <div className="text-[13px] text-[#64748B]">
          {category ?? 'No category'} · /blog/{p.slug}
        </div>
      </div>
      <PostEditor key={p.id} action={saveBlogPost} post={p} article={article} {...options} />
    </>
  );
}
