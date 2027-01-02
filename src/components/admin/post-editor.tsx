'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { SavePostResult } from '@/lib/blog-actions';
import type { EditorImage, RelatedChoice, Snippet } from '@/lib/blog-editor-actions';
import { tableOfContents, unfinished, type Doc } from '@/lib/blog-content';
import { slugify } from '@/lib/form-data';
import type { PostAuthor } from '@/components/blog/author-box';
import type { BodyExtras } from '@/components/blog/post-body';
import { BlogEditor, type BlogEditorHandle } from './blog-editor/blog-editor';
import { ImageField } from './blog-editor/image-field';
import { RelatedField } from './blog-editor/related-field';
import { SeoChecks, type SeoFields } from './blog-editor/seo-panel';
import { Dialog } from './dialog';
import { FormShell } from './form-shell';
import { FormField, Section, SwitchField, btn, inputCls, selectCls, textareaCls } from './kit';
import { toast } from './toaster';

export type EditablePost = {
  id: string;
  slug: string;
  title: string;
  standfirst: string | null;
  category_id: string | null;
  is_featured: boolean;
  is_published: boolean;
  published_at: string | null;
  updated_at: string | null;
  seo_title: string | null;
  seo_description: string | null;
  canonical_url: string | null;
  focus_keyword: string | null;
  byline_author_id: string | null;
  cover: EditorImage | null;
  og_image: EditorImage | null;
  tags: string[];
  related: RelatedChoice[];
};

export type AuthorChoice = { id: string; author: PostAuthor };

const LOST =
  'The post could not be saved. Check your internet and try again; your text is still here.';

/**
 * The blog post screen: the article in the middle, its table of contents and
 * settings beside it, search and sharing below. saveBlogPost answers with the
 * outcome, so an error never costs the text.
 */
export function PostEditor({
  action,
  post,
  article,
  categories,
  authors,
  founder,
  snippets,
  labels,
  siteHost,
}: {
  action: (fd: FormData) => Promise<SavePostResult>;
  post?: EditablePost;
  /** The article to start from; an older post's text is already turned into blocks. */
  article: Doc;
  categories: { id: string; name: string }[];
  authors: AuthorChoice[];
  /** Shown when no author is chosen. */
  founder: PostAuthor | null;
  snippets: Snippet[];
  labels: BodyExtras['labels'];
  siteHost: string;
}) {
  const router = useRouter();
  const editor = useRef<BlogEditorHandle>(null);
  const uploads = useRef(new Set<Promise<unknown>>());
  const form = useRef<HTMLFormElement>(null);
  const seenAt = useRef(post?.updated_at ?? '');
  const running = useRef(false);

  const start = {
    title: post?.title ?? '',
    slug: post?.slug ?? '',
    seoTitle: post?.seo_title ?? '',
    seoDescription: post?.seo_description ?? '',
    keyword: post?.focus_keyword ?? '',
  };
  const [doc, setDoc] = useState<Doc>(article);
  const [heading, setHeading] = useState(-1);
  const [fields, setFields] = useState<SeoFields>(start);
  const [cover, setCover] = useState(post?.cover ?? null);
  const [og, setOg] = useState(post?.og_image ?? null);
  const [authorId, setAuthorId] = useState(post?.byline_author_id ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  const toc = useMemo(() => tableOfContents(doc), [doc]);
  const author = authors.find((a) => a.id === authorId)?.author ?? founder;
  const extras = useMemo<BodyExtras>(() => ({ author, listings: {}, labels }), [author, labels]);
  const set = (key: keyof SeoFields) => (e: { target: { value: string } }) =>
    setFields((f) => ({ ...f, [key]: e.target.value }));
  const track = (work: Promise<unknown>) => {
    uploads.current.add(work);
    void work.finally(() => uploads.current.delete(work));
  };

  async function save(el: HTMLFormElement, overwrite = false): Promise<boolean> {
    // A second press while the first is on its way would make two posts.
    if (running.current) return false;
    running.current = true;
    form.current = el;
    setMessage(null);
    try {
      const title = el.elements.namedItem('title') as HTMLInputElement;
      if (!title.value.trim()) {
        setMessage('Give the post a title.');
        title.focus();
        return false;
      }
      setBusy('Waiting for the pictures…');
      while (uploads.current.size) await Promise.allSettled([...uploads.current]);
      const current = await editor.current?.read();
      if (!current) return false;
      const problem = unfinished(current);
      if (problem) {
        setMessage(problem);
        return false;
      }
      setBusy('Saving…');
      const fd = new FormData(el);
      fd.set('content', JSON.stringify(current));
      fd.set('seen_at', seenAt.current);
      if (overwrite) fd.set('overwrite', 'true');
      const r = await action(fd).catch((): SavePostResult => ({ ok: false, error: LOST }));
      if (!r.ok) {
        if (r.conflict) setConflict(true);
        setMessage(r.error);
        return false;
      }
      seenAt.current = r.savedAt;
      toast(r.message);
      const slug = el.elements.namedItem('slug') as HTMLInputElement;
      slug.value = r.slug;
      setFields((f) => ({ ...f, slug: r.slug }));
      if (post) router.refresh();
      else router.replace(`/admin/blog/${r.id}`);
      return true;
    } finally {
      running.current = false;
      setBusy(null);
    }
  }

  const share = og ?? cover;
  const shareTitle = fields.seoTitle.trim() || fields.title.trim() || 'Post title';

  const content = (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-4">
        <Section title="Post">
          <FormField label="Title" htmlFor="p-title" required full>
            <input
              id="p-title"
              name="title"
              maxLength={200}
              defaultValue={post?.title}
              onChange={set('title')}
              className={inputCls}
            />
          </FormField>
          <FormField
            label="Slug"
            htmlFor="p-slug"
            full
            help="Leave blank to make one from the title."
          >
            <div className="flex items-center overflow-hidden rounded-lg border border-[#E2E8F0] bg-white focus-within:border-[#1884E7]">
              <span className="pl-3 text-sm text-[#94A3B8]">/blog/</span>
              <input
                id="p-slug"
                name="slug"
                defaultValue={post?.slug}
                onChange={set('slug')}
                placeholder={slugify(fields.title)}
                className="h-[38px] min-w-0 flex-1 border-0 bg-transparent px-1 text-sm outline-none"
              />
            </div>
          </FormField>
          <FormField
            label="Standfirst"
            htmlFor="p-stand"
            full
            help="The short intro under the title."
          >
            <textarea
              id="p-stand"
              name="standfirst"
              rows={2}
              maxLength={500}
              defaultValue={post?.standfirst ?? ''}
              className={textareaCls}
            />
          </FormField>
        </Section>

        <BlogEditor
          ref={editor}
          initial={article}
          snippets={snippets}
          extras={extras}
          onChange={(d, h) => {
            setDoc(d);
            setHeading(h);
          }}
        />

        <Section title="SEO">
          <FormField
            label="Focus keyword"
            htmlFor="p-key"
            full
            help="The search the post should be found for. Not shown on the site."
          >
            <input
              id="p-key"
              name="focus_keyword"
              maxLength={100}
              defaultValue={start.keyword}
              onChange={set('keyword')}
              className={inputCls}
            />
          </FormField>
          <FormField
            label="SEO title"
            htmlFor="p-seot"
            full
            help="Aim for 60 characters or fewer. Blank uses the post title."
          >
            <input
              id="p-seot"
              name="seo_title"
              maxLength={200}
              defaultValue={start.seoTitle}
              onChange={set('seoTitle')}
              className={inputCls}
            />
          </FormField>
          <FormField
            label="Meta description"
            htmlFor="p-seod"
            full
            help="Aim for 160 characters or fewer."
          >
            <textarea
              id="p-seod"
              name="seo_description"
              rows={3}
              maxLength={300}
              defaultValue={start.seoDescription}
              onChange={set('seoDescription')}
              className={textareaCls}
            />
          </FormField>
          <FormField
            label="Canonical URL"
            htmlFor="p-can"
            full
            help="Leave blank to use this post’s own address."
          >
            <input
              id="p-can"
              name="canonical_url"
              type="url"
              defaultValue={post?.canonical_url ?? ''}
              placeholder="https://"
              className={inputCls}
            />
          </FormField>
          <FormField
            label="Social share image"
            full
            help="Shown when the post is shared. 1200 × 630 is best. Without one, the cover image is used, then the site’s own."
          >
            <ImageField
              name="og_image_id"
              initial={post?.og_image ?? null}
              title="Social share image"
              empty="Choose a picture"
              shape={1.91}
              onChange={setOg}
              track={track}
            />
          </FormField>
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-[13px] font-semibold">Social share preview</p>
            <div className="max-w-md overflow-hidden rounded-xl border border-[#E2E8F0]">
              {share ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={share.url} alt="" className="aspect-[1.91/1] w-full object-cover" />
              ) : (
                <div className="grid aspect-[1.91/1] place-items-center bg-[#062347] text-sm text-white/70">
                  The site’s own share image
                </div>
              )}
              <div className="bg-[#F8FAFC] px-3.5 py-2.5">
                <div className="text-[12px] text-[#64748B]">{siteHost}</div>
                <div className="line-clamp-2 text-sm font-semibold text-[#062347]">
                  {shareTitle}
                </div>
              </div>
            </div>
          </div>
        </Section>
      </div>

      <div className="flex min-w-0 flex-col gap-4 self-stretch">
        <SideBox title="Table of contents" sticky>
          {toc.length ? (
            <ol className="m-0 max-h-80 list-none overflow-y-auto border-l-2 border-[#E2E8F0] p-0 text-[13px]">
              {toc.map((t, i) => (
                <li key={t.id}>
                  <button
                    type="button"
                    aria-current={i === heading ? 'location' : undefined}
                    onClick={() => editor.current?.goToHeading(i)}
                    style={{ paddingLeft: 12 + (t.level - 2) * 14 }}
                    className="-ml-0.5 block w-full cursor-pointer border-0 border-l-2 border-solid border-transparent bg-transparent py-1.5 pr-1 text-left leading-snug text-[#475569] hover:text-[#0C8226] aria-[current]:border-[#0C8226] aria-[current]:font-semibold aria-[current]:text-[#0C8226]"
                  >
                    {t.text}
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="m-0 text-[13px] text-[#64748B]">
              Headings in the article appear here by themselves. Without any, the page shows no
              table of contents.
            </p>
          )}
        </SideBox>

        <SideBox title="Publishing">
          <SwitchField
            name="is_published"
            label="Published"
            defaultChecked={post?.is_published}
            help={
              post?.published_at
                ? `First published ${new Date(post.published_at).toLocaleDateString('en-GB')}. The date is kept if you unpublish and publish again.`
                : 'Off keeps it as a draft that only staff can see.'
            }
          />
          <SwitchField
            name="is_featured"
            label="Featured on blog home"
            defaultChecked={post?.is_featured}
            help="The newest featured post is shown large at the top of the blog."
          />
        </SideBox>

        <SideBox title="Details">
          <FormField label="Cover image" full help="Shown large above the article and on cards.">
            <ImageField
              name="cover_image_id"
              initial={post?.cover ?? null}
              title="Cover image"
              empty="Choose a picture"
              onChange={setCover}
              track={track}
            />
          </FormField>
          <FormField
            label="Author"
            htmlFor="p-author"
            full
            help={founder ? `None: ${founder.name}, from the About page.` : undefined}
          >
            <select
              id="p-author"
              name="byline_author_id"
              value={authorId}
              onChange={(e) => setAuthorId(e.target.value)}
              className={selectCls}
            >
              <option value="">None</option>
              {authors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.author.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Category" htmlFor="p-cat" full>
            <select
              id="p-cat"
              name="category_id"
              defaultValue={post?.category_id ?? ''}
              className={selectCls}
            >
              <option value="">None</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField
            label="Tags"
            htmlFor="p-tags"
            full
            help="Separate with commas. New tags are created."
          >
            <input
              id="p-tags"
              name="tags"
              defaultValue={post?.tags.join(', ')}
              placeholder="Local SEO, Reviews"
              className={inputCls}
            />
          </FormField>
          <FormField
            label="Related posts"
            htmlFor="p-rel"
            full
            help="Three are shown. Left empty, the site chooses them."
          >
            <RelatedField id="p-rel" postId={post?.id ?? null} initial={post?.related ?? []} />
          </FormField>
        </SideBox>

        <SideBox title="SEO check">
          <SeoChecks doc={doc} fields={fields} />
        </SideBox>
      </div>
    </div>
  );

  return (
    <>
      <FormShell
        onSubmit={(el) => save(el)}
        onDiscard={() => {
          setDoc(article);
          setFields(start);
          setCover(post?.cover ?? null);
          setOg(post?.og_image ?? null);
          setAuthorId(post?.byline_author_id ?? '');
          setMessage(null);
        }}
        busy={busy}
        message={message}
        hidden={post ? <input type="hidden" name="id" value={post.id} /> : null}
        panels={[{ id: 'post', label: 'Post', content }]}
        saveLabel={post ? 'Save changes' : 'Add post'}
        alwaysShowBar={!post}
      />
      {conflict && post ? (
        <Dialog
          title="Someone else changed this post"
          body="It was saved from another window after you opened it here. Saving now replaces their version with yours."
          onCancel={() => setConflict(false)}
          footer={
            <>
              <a
                href={`/admin/blog/${post.id}`}
                target="_blank"
                rel="noopener"
                className={`${btn.secondary} mr-auto hover:no-underline`}
              >
                See their version
              </a>
              <button type="button" className={btn.secondary} onClick={() => setConflict(false)}>
                Keep writing
              </button>
              <button
                type="button"
                className={btn.danger}
                onClick={() => {
                  setConflict(false);
                  if (form.current) void save(form.current, true);
                }}
              >
                Replace with mine
              </button>
            </>
          }
        />
      ) : null}
    </>
  );
}

function SideBox({
  title,
  sticky = false,
  children,
}: {
  title: string;
  /** Stays in view beside a long article, over the boxes that scroll away. */
  sticky?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`rounded-lg border border-[#E2E8F0] bg-white p-4 ${
        sticky ? 'z-10 xl:sticky xl:top-0 xl:shadow-xs' : ''
      }`}
    >
      <h2 className="font-display m-0 mb-3 text-[15px] font-bold text-[#062347]">{title}</h2>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}
