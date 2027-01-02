'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { EditorImage } from '@/lib/blog-editor-actions';
import { saveProject } from '@/lib/project-actions';
import { slugify } from '@/lib/form-data';
import { GalleryField } from './blog-editor/gallery-field';
import { ImageField } from './blog-editor/image-field';
import { FormShell } from './form-shell';
import { FormField, Section, SwitchField, inputCls, selectCls, textareaCls } from './kit';
import { toast } from './toaster';

export type EditableProject = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  client_name: string | null;
  website_url: string | null;
  client_text: string;
  need_text: string;
  web_line: string;
  web_points: string;
  seo_line: string;
  seo_points: string;
  results: string;
  seo_title: string | null;
  seo_description: string | null;
  on_web: boolean;
  on_seo: boolean;
  on_about: boolean;
  testimonial_id: string | null;
  is_published: boolean;
};

const LOST =
  'The project could not be saved. Check your internet and try again; your text is still here.';

type TextKey = {
  [K in keyof EditableProject]: EditableProject[K] extends string | null ? K : never;
}[keyof EditableProject];

export function ProjectForm({
  project: p,
  cover,
  logo,
  gallery,
  testimonials,
}: {
  project: EditableProject | null;
  cover: EditorImage | null;
  logo: EditorImage | null;
  gallery: EditorImage[];
  testimonials: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [name, setName] = useState(p?.name ?? '');
  const [slug, setSlug] = useState(p?.slug ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(form: HTMLFormElement): Promise<boolean> {
    if (!form.reportValidity()) return false;
    setBusy('Saving…');
    setMessage(null);
    const res = await saveProject(new FormData(form)).catch(
      () => ({ ok: false, error: LOST }) as const,
    );
    setBusy(null);
    if (!res.ok) {
      setMessage(res.error);
      return false;
    }
    toast(res.message);
    if (p) router.refresh();
    else router.replace(`/admin/projects/${res.id}`);
    return true;
  }

  const line = (key: TextKey, label: string, max: number, help?: string) => (
    <FormField label={label} htmlFor={`p-${key}`} full help={help}>
      <input
        id={`p-${key}`}
        name={key}
        maxLength={max}
        defaultValue={p?.[key] ?? ''}
        className={inputCls}
      />
    </FormField>
  );
  const box = (key: TextKey, label: string, rows: number, max: number, help?: string) => (
    <FormField label={label} htmlFor={`p-${key}`} full help={help}>
      <textarea
        id={`p-${key}`}
        name={key}
        rows={rows}
        maxLength={max}
        defaultValue={p?.[key] ?? ''}
        className={textareaCls}
      />
    </FormField>
  );

  return (
    <FormShell
      onSubmit={submit}
      onDiscard={() => {
        setName(p?.name ?? '');
        setSlug(p?.slug ?? '');
        setMessage(null);
      }}
      busy={busy}
      message={message}
      alwaysShowBar={!p}
      saveLabel={p ? 'Save changes' : 'Save project'}
      hidden={p ? <input type="hidden" name="id" value={p.id} /> : null}
      panels={[
        {
          id: 'project',
          label: 'Project',
          content: (
            <>
              <Section
                title="The project"
                description="What a card shows, and the top of its page."
              >
                <FormField label="Name" htmlFor="p-name" full required>
                  <input
                    id="p-name"
                    name="name"
                    required
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={inputCls}
                  />
                </FormField>
                <FormField
                  label="Page address"
                  htmlFor="p-slug"
                  full
                  help={`The page is /projects/${slugify(slug || name) || '…'}. Leave it blank to make it from the name.`}
                >
                  <input
                    id="p-slug"
                    name="slug"
                    maxLength={80}
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    className={inputCls}
                  />
                </FormField>
                {box(
                  'summary',
                  'Short description',
                  2,
                  300,
                  'One or two sentences. It is also what Google sees when you write no other description.',
                )}
                {line('client_name', 'Client', 120, 'For your own record.')}
                {line(
                  'website_url',
                  'The client’s website',
                  500,
                  'Opens in a new tab. Take it away if the website goes offline.',
                )}
                <FormField
                  label="Main picture"
                  full
                  help="A wide screenshot of the website, 1200×750 or larger."
                >
                  <ImageField
                    name="cover_id"
                    initial={cover}
                    title="Main picture"
                    empty="Choose a picture"
                  />
                </FormField>
              </Section>
              <Section
                title="Where it is shown"
                description="Every project that is shown has its own page and stands on /projects."
              >
                <SwitchField
                  name="is_published"
                  label="Show on the website"
                  help="Off is a draft: no visitor and no search engine can open it."
                  defaultChecked={p?.is_published ?? false}
                />
                <SwitchField
                  name="on_about"
                  label="About page"
                  defaultChecked={p?.on_about ?? true}
                />
                <SwitchField
                  name="on_web"
                  label="Web development page"
                  help="Its card there shows only the website work."
                  defaultChecked={p?.on_web ?? true}
                />
                <SwitchField
                  name="on_seo"
                  label="SEO services page"
                  help="Its card there shows only the SEO work."
                  defaultChecked={p?.on_seo ?? false}
                />
              </Section>
            </>
          ),
        },
        {
          id: 'story',
          label: 'What we did',
          content: (
            <>
              <Section title="The client" description="A part with no text is not shown.">
                {box('client_text', 'Who the client is', 3, 3000)}
                {box('need_text', 'What they needed', 3, 3000)}
              </Section>
              <Section title="Website work">
                {line(
                  'web_line',
                  'One sentence for the card',
                  300,
                  'Shown on the web development page.',
                )}
                {box('web_points', 'What we built', 6, 3000, 'One point on each line.')}
              </Section>
              <Section title="SEO work">
                {line(
                  'seo_line',
                  'One sentence for the card',
                  300,
                  'Shown on the SEO services page.',
                )}
                {box('seo_points', 'What we did for SEO', 6, 3000, 'One point on each line.')}
              </Section>
              <Section title="Results">
                {box(
                  'results',
                  'Results',
                  4,
                  3000,
                  'One point on each line. Write only real figures the client agrees to. Left blank, the page has no Results.',
                )}
                <FormField
                  label="What the client says"
                  htmlFor="p-testimonial"
                  full
                  help="One of the testimonials from Admin → Testimonials."
                >
                  <select
                    id="p-testimonial"
                    name="testimonial_id"
                    defaultValue={p?.testimonial_id ?? ''}
                    className={selectCls}
                  >
                    <option value="">None</option>
                    {testimonials.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              </Section>
            </>
          ),
        },
        {
          id: 'pictures',
          label: 'Pictures',
          content: (
            <Section
              title="More pictures"
              description="Shown on the project’s page, in this order. Use the client’s pictures only with their permission."
            >
              <div className="sm:col-span-2">
                <GalleryField name="gallery" initial={gallery} max={12} title="Add a picture" />
              </div>
              <FormField
                label="Client’s logo"
                full
                help="For your own record; no page shows it yet."
              >
                <ImageField
                  name="logo_id"
                  initial={logo}
                  title="Client’s logo"
                  empty="Choose a logo"
                />
              </FormField>
            </Section>
          ),
        },
        {
          id: 'seo',
          label: 'SEO',
          content: (
            <Section
              title="Google title and description"
              description="Left blank, they are made from the name and the short description."
            >
              {line('seo_title', 'SEO title', 200, 'About 60 characters.')}
              {box('seo_description', 'Meta description', 3, 400, 'About 155 characters.')}
            </Section>
          ),
        },
      ]}
    />
  );
}
