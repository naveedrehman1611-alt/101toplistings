import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase-server';
import { requireRole } from '@/lib/auth';
import { mediaUrl } from '@/lib/media';
import type { EditorImage } from '@/lib/blog-editor-actions';
import { BackLink, Pill, btn } from '@/components/admin/kit';
import { ProjectForm, type EditableProject } from '@/components/admin/project-form';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Edit project' };

type Row = EditableProject & {
  cover_id: string | null;
  logo_id: string | null;
  gallery: string[] | null;
};

/** One project, or an empty form at /admin/projects/new. */
export default async function EditProject({ params }: { params: Promise<{ id: string }> }) {
  await requireRole('editor');
  const { id } = await params;
  const isNew = id === 'new';
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [{ data }, { data: said }] = await Promise.all([
    isNew
      ? Promise.resolve({ data: null })
      : supabase.from('projects').select('*').eq('id', id).maybeSingle(),
    supabase.from('testimonials').select('id, person_name, company_name').order('sort_order'),
  ]);
  const project = data as Row | null;
  if (!isNew && !project) notFound();

  const ids = [project?.cover_id, project?.logo_id, ...(project?.gallery ?? [])].filter(
    (x): x is string => !!x,
  );
  const { data: media } = ids.length
    ? await supabase.from('media').select('id, path, alt, width, height').in('id', ids)
    : { data: [] };
  const images = new Map(
    (media ?? []).map((m): [string, EditorImage] => [
      m.id,
      { ...m, alt: m.alt ?? '', url: mediaUrl(m.path) },
    ]),
  );
  const image = (key: string | null | undefined) => (key ? (images.get(key) ?? null) : null);

  return (
    <>
      <div className="flex flex-col gap-2.5">
        <BackLink href="/admin/projects">All projects</BackLink>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display m-0 text-2xl font-bold text-[#062347]">
            {project?.name ?? 'New project'}
          </h1>
          {project ? (
            <Pill tone={project.is_published ? 'published' : 'draft'}>
              {project.is_published ? 'On the website' : 'Draft'}
            </Pill>
          ) : null}
          {project?.is_published ? (
            <a
              href={`/projects/${project.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`${btn.secondary} ml-auto hover:no-underline`}
            >
              See the page
            </a>
          ) : null}
        </div>
      </div>
      <ProjectForm
        key={project?.id ?? 'new'}
        project={project}
        cover={image(project?.cover_id)}
        logo={image(project?.logo_id)}
        gallery={(project?.gallery ?? []).flatMap((g) => image(g) ?? [])}
        testimonials={(said ?? []).map((t) => ({
          id: t.id,
          label: [t.person_name, t.company_name].filter(Boolean).join(', '),
        }))}
      />
    </>
  );
}
