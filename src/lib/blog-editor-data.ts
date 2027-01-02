import 'server-only';
import type { AuthorChoice, EditablePost } from '@/components/admin/post-editor';
import type { BodyExtras } from '@/components/blog/post-body';
import type { PostAuthor } from '@/components/blog/author-box';
import { markdownToBlocks, parseContent, type Doc } from './blog-content';
import type { EditorImage, RelatedChoice, Snippet } from './blog-editor-actions';
import { postAuthor } from './blog-extras';
import { getPageContent } from './content/get';
import { mediaUrl } from './media';
import { isMissingColumnError } from './review-criteria';
import { SITE_URL } from './supabase';
import { createClient } from './supabase-server';

/** What the post screen needs besides the post, for a new one and an existing one alike. */

export type EditorOptions = {
  categories: { id: string; name: string }[];
  authors: AuthorChoice[];
  founder: PostAuthor | null;
  snippets: Snippet[];
  labels: BodyExtras['labels'];
  siteHost: string;
};

type MediaRow = {
  id: string;
  path: string;
  alt: string | null;
  width: number | null;
  height: number | null;
};
const MEDIA = 'id, path, alt, width, height';
const image = (m: MediaRow | null | undefined): EditorImage | null =>
  m ? { ...m, alt: m.alt ?? '', url: mediaUrl(m.path) } : null;

/** `authorId` is the post's own author, listed even when no longer active. */
export async function getEditorOptions(authorId?: string | null): Promise<EditorOptions> {
  const supabase = await createClient();
  const [categories, authors, snippets, founder, words] = await Promise.all([
    supabase.from('blog_categories').select('id, name').order('sort_order').order('name'),
    supabase
      .from('blog_authors')
      .select(
        'id, name, role, bio, profile_url, is_active, ' +
          'photo:media!blog_authors_photo_id_fkey(path, alt, width, height)',
      )
      .order('name'),
    supabase.from('blog_snippets').select('id, name, content').order('name').limit(100),
    postAuthor(null),
    getPageContent('blog_post'),
  ]);
  const rows = (authors.data ?? []) as unknown as {
    id: string;
    name: string;
    role: string | null;
    bio: string | null;
    profile_url: string | null;
    is_active: boolean;
    photo: { path: string } | null;
  }[];
  return {
    categories: categories.data ?? [],
    authors: rows
      .filter((a) => a.is_active || a.id === authorId)
      .map((a) => ({
        id: a.id,
        author: {
          name: a.name,
          role: a.role ?? '',
          bio: a.bio ?? '',
          photo: a.photo ? mediaUrl(a.photo.path) : null,
          href: a.profile_url ?? '',
          founder: false,
        },
      })),
    founder,
    snippets: (snippets.data ?? []).map((s) => ({
      id: s.id as string,
      name: s.name as string,
      content: parseContent(s.content),
    })),
    labels: { ...words.blocks, written_by: words.share.written_by },
    siteHost: new URL(SITE_URL).host.replace(/^www\./, ''),
  };
}

const COLUMNS =
  'id, slug, title, standfirst, body, category_id, is_featured, is_published, published_at, ' +
  `updated_at, seo_title, seo_description, canonical_url, cover:media!blog_posts_cover_fk(${MEDIA})`;
const COLUMNS_0033 =
  `${COLUMNS}, content, focus_keyword, byline_author_id, ` +
  `og_image:media!blog_posts_og_image_id_fkey(${MEDIA})`;

export async function getPostToEdit(
  id: string,
): Promise<{ post: EditablePost; article: Doc } | null> {
  const supabase = await createClient();
  const run = (columns: string) =>
    supabase.from('blog_posts').select(columns).eq('id', id).maybeSingle();
  let { data, error } = await run(COLUMNS_0033);
  // Before 0033 has run the post still opens, though it cannot be saved.
  if (error && (isMissingColumnError(error) || error.code === 'PGRST200')) {
    ({ data, error } = await run(COLUMNS));
  }
  if (error) throw error;
  if (!data) return null;
  const row = data as unknown as Omit<EditablePost, 'cover' | 'og_image' | 'tags' | 'related'> & {
    body: string | null;
    content?: unknown;
    cover: MediaRow | null;
    og_image?: MediaRow | null;
  };
  const [tags, related] = await Promise.all([
    supabase.from('blog_post_tags').select('blog_tags(name)').eq('post_id', id),
    supabase
      .from('blog_related_posts')
      .select('post:blog_posts!blog_related_posts_related_post_id_fkey(id, title, is_published)')
      .eq('post_id', id)
      .order('sort_order'),
  ]);
  const { body, content, ...post } = row;
  return {
    article: content ? parseContent(content) : markdownToBlocks(body ?? ''),
    post: {
      ...post,
      focus_keyword: post.focus_keyword ?? null,
      byline_author_id: post.byline_author_id ?? null,
      cover: image(row.cover),
      og_image: image(row.og_image),
      tags: (tags.data ?? [])
        .map((r) => (r.blog_tags as unknown as { name: string } | null)?.name)
        .filter((n): n is string => Boolean(n))
        .sort(),
      related: (related.data ?? []).flatMap(
        (r) => (r.post as unknown as RelatedChoice | null) ?? [],
      ),
    },
  };
}
