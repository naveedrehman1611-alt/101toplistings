'use server';

import { createClient } from './supabase-server';
import { getCurrentUser, roleAtLeast } from './auth';
import { writeAudit } from './audit';
import { check } from './action-flow';
import { FormError, errorMessage, text } from './form-data';
import { objectName, putObject, readImageUpload, removeObjects } from './media-upload';
import { mediaUrl } from './media';
import { ContentError, parseContent, type Doc } from './blog-content';

/**
 * What the blog editor asks for while someone is writing: images, listings,
 * related posts and saved blocks. Each is a public endpoint, so each checks the
 * role itself, and answers with the outcome rather than redirecting: a redirect
 * would take the unsaved article with it.
 */

export type EditorImage = {
  id: string;
  path: string;
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
};
type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

async function asEditor<T>(run: (userId: string) => Promise<T>): Promise<Result<T>> {
  try {
    const user = await getCurrentUser();
    if (!user) throw new FormError('You have been signed out. Sign in again in another tab.');
    if (!roleAtLeast(user.role, 'editor')) {
      throw new FormError('You do not have permission to do that.');
    }
    return { ok: true, ...(await run(user.id)) };
  } catch (e) {
    if (e instanceof ContentError) return { ok: false, error: e.message };
    if (!(e instanceof FormError)) console.error('[blog editor]', e);
    return { ok: false, error: errorMessage(e) };
  }
}

const COLUMNS = 'id, path, alt, width, height';
type Row = {
  id: string;
  path: string;
  alt: string | null;
  width: number | null;
  height: number | null;
};
const toImage = (r: Row): EditorImage => ({ ...r, alt: r.alt ?? '', url: mediaUrl(r.path) });

/** Stores one picture in the media library and hands it back for the editor to place. */
export async function uploadBlogImage(fd: FormData): Promise<Result<{ image: EditorImage }>> {
  return asEditor(async (userId) => {
    const supabase = await createClient();
    const file = await readImageUpload(fd);
    const path = `library/${new Date().getUTCFullYear()}/${objectName(file)}`;
    await putObject(supabase, path, file);
    const { data, error } = await supabase
      .from('media')
      .insert({
        path,
        alt: text(fd, 'alt', 300),
        width: file.width,
        height: file.height,
        size_bytes: file.size,
        mime_type: file.mime,
        folder: 'library',
        uploaded_by: userId,
      })
      .select('*')
      .single();
    if (error) {
      // Without a row nothing can find the file again, so do not leave it behind.
      await removeObjects(supabase, [path]);
      throw error;
    }
    await writeAudit(userId, 'create', 'media', data.id, null, data);
    return { image: toImage(data as Row) };
  });
}

const PAGE = 24;

/** The media library, newest first; `q` looks in the alt text. */
export async function listBlogImages(
  q: string,
  page: number,
): Promise<Result<{ images: EditorImage[]; more: boolean }>> {
  return asEditor(async () => {
    const supabase = await createClient();
    const from = Math.max(0, Math.min(500, Math.trunc(Number(page)) || 0)) * PAGE;
    let query = supabase
      .from('media')
      .select(COLUMNS)
      .eq('folder', 'library')
      .order('created_at', { ascending: false })
      .range(from, from + PAGE);
    const term = like(q);
    if (term) query = query.ilike('alt', term);
    const rows = check(await query) as Row[];
    return { images: rows.slice(0, PAGE).map(toImage), more: rows.length > PAGE };
  });
}

/** An ilike pattern with the wildcards taken literally, or null when there is nothing to look for. */
function like(q: unknown): string | null {
  const t = typeof q === 'string' ? q.trim().slice(0, 100) : '';
  return t ? `%${t.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
}

export type FoundListing = { id: string; name: string; slug: string };

/** Live listings only: one that is not on the site has no card to show. */
export async function searchBlogListings(q: string): Promise<Result<{ listings: FoundListing[] }>> {
  return asEditor(async () => {
    const term = like(q);
    if (!term) return { listings: [] };
    const supabase = await createClient();
    const rows = check(
      await supabase
        .from('public_listings')
        .select('id, name, slug')
        .ilike('name', term)
        .order('name')
        .limit(8),
    );
    return { listings: rows as FoundListing[] };
  });
}

export type RelatedChoice = { id: string; title: string; is_published: boolean };

/** Posts to choose as related, never the one being edited. */
export async function searchRelatedPosts(
  q: string,
  exceptId: string | null,
): Promise<Result<{ posts: RelatedChoice[] }>> {
  return asEditor(async () => {
    const supabase = await createClient();
    let query = supabase
      .from('blog_posts')
      .select('id, title, is_published')
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(8);
    const term = like(q);
    if (term) query = query.ilike('title', term);
    if (exceptId && /^[0-9a-f-]{36}$/i.test(exceptId)) query = query.neq('id', exceptId);
    return { posts: check(await query) as RelatedChoice[] };
  });
}

export type Snippet = { id: string; name: string; content: Doc };

export async function saveBlogSnippet(
  name: string,
  content: unknown,
): Promise<Result<{ snippet: Snippet }>> {
  return asEditor(async (userId) => {
    const title = typeof name === 'string' ? name.trim().slice(0, 120) : '';
    if (!title) throw new FormError('Give the block a name.');
    const doc = parseContent(typeof content === 'string' ? content : JSON.stringify(content));
    if (!doc.content.length) throw new FormError('There is nothing in this block to save.');
    const supabase = await createClient();
    const row = check(
      await supabase
        .from('blog_snippets')
        .insert({ name: title, content: doc, created_by: userId })
        .select('*')
        .single(),
    );
    await writeAudit(userId, 'create', 'blog_snippet', row.id, null, row);
    return { snippet: { id: row.id, name: row.name, content: doc } };
  });
}

/** Posts that already use the block keep their own copy of it. */
export async function deleteBlogSnippet(id: string): Promise<Result<{ id: string }>> {
  return asEditor(async (userId) => {
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) {
      throw new FormError('Nothing selected.');
    }
    const supabase = await createClient();
    const before = check(
      await supabase.from('blog_snippets').delete().eq('id', id).select('*').maybeSingle(),
    );
    if (before) await writeAudit(userId, 'delete', 'blog_snippet', id, before, null);
    return { id };
  });
}
