'use server';

import type { SupabaseClient } from '@supabase/supabase-js';
import { revalidatePath, updateTag } from 'next/cache';
import { createClient } from './supabase-server';
import { SEARCH_TAG } from './supabase';
import { getCurrentUser, requireRole, roleAtLeast } from './auth';
import { writeAudit } from './audit';
import { check, runAndReturn } from './action-flow';
import {
  FormError,
  bool,
  errorMessage,
  num,
  required,
  slugFrom,
  slugify,
  text,
  uuid,
} from './form-data';
import {
  ContentError,
  contentText,
  mediaIds,
  parseContent,
  unfinished,
  walk,
  type Doc,
} from './blog-content';
import { canonicalUrl, parseTags, readMinutes, type TagInput } from './blog-input';
import { notifyIndexNow } from './indexnow';

// Each action re-checks the role itself: a Server Action is a public endpoint,
// so the admin layout's check does not protect it. RLS enforces it a third time.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A slug no other post uses. A clash gets a numeric suffix rather than an error
 * so a long draft is never lost to a redirect over a taken slug.
 */
async function freePostSlug(
  supabase: SupabaseClient,
  wanted: string,
  exceptId: string | null,
): Promise<string> {
  const base = slugify(wanted);
  if (!base) throw new FormError('A slug could not be made from that title.');
  for (let i = 1; i < 50; i++) {
    const candidate = i === 1 ? base : `${base}-${i}`;
    let q = supabase.from('blog_posts').select('id').eq('slug', candidate);
    if (exceptId) q = q.neq('id', exceptId);
    const { data } = await q.limit(1);
    if (!data || data.length === 0) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/**
 * Replaces the post's tag set. Missing tags are created; existing ones are
 * matched by slug and keep their stored name, so "local seo" does not rename
 * "Local SEO" for every other post.
 */
async function writeTags(supabase: SupabaseClient, postId: string, tags: TagInput[]) {
  let ids: string[] = [];
  if (tags.length > 0) {
    check(
      await supabase.from('blog_tags').upsert(tags, { onConflict: 'slug', ignoreDuplicates: true }),
    );
    const rows = check(
      await supabase
        .from('blog_tags')
        .select('id')
        .in(
          'slug',
          tags.map((t) => t.slug),
        ),
    );
    ids = (rows ?? []).map((r: { id: string }) => r.id);
  }
  check(await supabase.from('blog_post_tags').delete().eq('post_id', postId));
  if (ids.length > 0) {
    check(
      await supabase
        .from('blog_post_tags')
        .insert(ids.map((tag_id) => ({ post_id: postId, tag_id }))),
    );
  }
}

/** Tag names on a post, for the audit snapshot, so a tag change shows in before/after. */
async function tagNames(supabase: SupabaseClient, postId: string): Promise<string[]> {
  const { data } = await supabase
    .from('blog_post_tags')
    .select('blog_tags(name)')
    .eq('post_id', postId);
  return (data ?? [])
    .map((r) => (r.blog_tags as unknown as { name: string } | null)?.name)
    .filter((n): n is string => Boolean(n))
    .sort();
}

/**
 * The article as it will be stored: blocks this site knows, with every image
 * checked against the media library, so its address and size come from there and
 * never from the form.
 */
async function readArticle(supabase: SupabaseClient, fd: FormData): Promise<Doc> {
  const raw = fd.get('content');
  const doc = parseContent(typeof raw === 'string' ? raw : null);
  const problem = unfinished(doc);
  if (problem) throw new FormError(problem);
  await fillImages(supabase, doc);
  return doc;
}

async function fillImages(supabase: SupabaseClient, doc: Doc) {
  const ids = mediaIds(doc);
  if (!ids.length) return;
  const rows = check(
    await supabase.from('media').select('id, path, width, height').in('id', ids),
  ) as { id: string; path: string; width: number | null; height: number | null }[];
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const b of walk(doc)) {
    if (b.type !== 'image') continue;
    const m = byId.get(String(b.attrs?.id));
    if (!m) {
      throw new FormError(
        'An image in the article is no longer in the media library. Remove it or upload it again.',
      );
    }
    b.attrs = { ...b.attrs, path: m.path, width: m.width, height: m.height };
  }
}

const MAX_RELATED = 6;

/** The chosen related posts, in order. The post itself is never one of them. */
async function writeRelated(supabase: SupabaseClient, postId: string, fd: FormData) {
  const wanted = [...new Set(fd.getAll('related').map(String))]
    .filter((v) => UUID.test(v) && v !== postId)
    .slice(0, MAX_RELATED);
  // One deleted since the page was opened is left out rather than failing the save.
  const { data } = wanted.length
    ? await supabase.from('blog_posts').select('id').in('id', wanted)
    : { data: [] };
  const known = new Set((data ?? []).map((r) => r.id as string));
  check(await supabase.from('blog_related_posts').delete().eq('post_id', postId));
  const rows = wanted
    .filter((id) => known.has(id))
    .map((id, i) => ({ post_id: postId, related_post_id: id, sort_order: i }));
  if (rows.length) check(await supabase.from('blog_related_posts').insert(rows));
}

export type SavePostResult =
  | { ok: true; id: string; slug: string; savedAt: string; message: string }
  | { ok: false; error: string; conflict?: boolean };

/**
 * Answers with the outcome instead of redirecting: the article lives in the
 * browser until it is stored, and a redirect on an error would lose it.
 */
export async function saveBlogPost(fd: FormData): Promise<SavePostResult> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error:
        'You have been signed out. Sign in again in another tab, then save here. Your article is still on this page.',
    };
  }
  if (!roleAtLeast(user.role, 'editor')) {
    return { ok: false, error: 'You do not have permission to do that.' };
  }
  try {
    const result = await storePost(user.id, fd);
    if (result.ok) {
      updateTag(SEARCH_TAG);
      revalidatePath('/', 'layout');
    }
    return result;
  } catch (e) {
    if (!(e instanceof FormError || e instanceof ContentError)) {
      console.error('[blog] save failed:', e);
    }
    return { ok: false, error: e instanceof ContentError ? e.message : errorMessage(e) };
  }
}

async function storePost(userId: string, fd: FormData): Promise<SavePostResult> {
  const supabase = await createClient();
  const id = uuid(fd, 'id');
  const title = required(fd, 'title', 'Title', 200);
  const tags = parseTags(fd);
  const isPublished = bool(fd, 'is_published');
  const wantedSlug = text(fd, 'slug', 120) ?? title;
  const canonical = canonicalUrl(fd);
  const content = await readArticle(supabase, fd);

  // body is left alone: it keeps the text an older post was written in.
  const row = {
    title,
    slug: await freePostSlug(supabase, wantedSlug, id),
    standfirst: text(fd, 'standfirst', 500),
    content,
    category_id: uuid(fd, 'category_id'),
    cover_image_id: uuid(fd, 'cover_image_id'),
    og_image_id: uuid(fd, 'og_image_id'),
    byline_author_id: uuid(fd, 'byline_author_id'),
    focus_keyword: text(fd, 'focus_keyword', 100),
    read_minutes: readMinutes(contentText(content)),
    is_featured: bool(fd, 'is_featured'),
    is_published: isPublished,
    seo_title: text(fd, 'seo_title', 200),
    seo_description: text(fd, 'seo_description', 300),
    canonical_url: canonical,
    updated_at: new Date().toISOString(),
  };
  // Tell the editor when their chosen slug was taken and a suffix was added.
  const renamed = slugify(wantedSlug) !== row.slug ? ` The slug is /blog/${row.slug}.` : '';

  if (id) {
    const before = check(await supabase.from('blog_posts').select('*').eq('id', id).maybeSingle());
    if (!before) throw new FormError('This post has been deleted. Copy your text before leaving.');
    // Someone else saved it after this page was opened: say so, never overwrite quietly.
    const seen = text(fd, 'seen_at', 60);
    const conflict: SavePostResult = {
      ok: false,
      conflict: true,
      error: 'Someone else saved this post after you opened it.',
    };
    const overwrite = bool(fd, 'overwrite');
    if (!overwrite && before.updated_at !== seen) return conflict;
    const beforeTags = await tagNames(supabase, id);
    const patch = {
      ...row,
      // First publication stamps the date and it stays: unpublishing and
      // republishing must not move an old article to the top of the feed.
      published_at:
        isPublished && !before.published_at ? new Date().toISOString() : before.published_at,
    };
    let update = supabase.from('blog_posts').update(patch).eq('id', id);
    // The same check in the write itself, for two saves at the same moment.
    if (!overwrite && before.updated_at) update = update.eq('updated_at', before.updated_at);
    const after = check(await update.select('*').maybeSingle());
    if (!after) return conflict;
    await writeTags(supabase, id, tags);
    await writeRelated(supabase, id, fd);
    // A published post, or one just unpublished, changed what search engines should show.
    if (isPublished || before.is_published) {
      notifyIndexNow([
        `/blog/${row.slug}`,
        ...(before.slug !== row.slug ? [`/blog/${before.slug}`] : []),
      ]);
    }
    await writeAudit(
      userId,
      'update',
      'blog_post',
      id,
      { ...before, tags: beforeTags },
      { ...after, tags: await tagNames(supabase, id) },
    );
    return {
      ok: true,
      id,
      slug: row.slug,
      savedAt: after.updated_at,
      message: `Saved ${title}.${renamed}`,
    };
  }

  const after = check(
    await supabase
      .from('blog_posts')
      .insert({
        ...row,
        author_id: userId,
        published_at: isPublished ? new Date().toISOString() : null,
      })
      .select('*')
      .single(),
  );
  await writeTags(supabase, after.id, tags);
  await writeRelated(supabase, after.id, fd);
  if (isPublished) notifyIndexNow([`/blog/${row.slug}`]);
  await writeAudit(userId, 'create', 'blog_post', after.id, null, {
    ...after,
    tags: await tagNames(supabase, after.id),
  });
  return {
    ok: true,
    id: after.id,
    slug: row.slug,
    savedAt: after.updated_at,
    message: `Added ${title}.${renamed}`,
  };
}

export async function deleteBlogPost(fd: FormData) {
  const user = await requireRole('editor');
  await runAndReturn('/admin/blog', async () => {
    const id = uuid(fd, 'id');
    if (!id) throw new FormError('Nothing selected.');
    const supabase = await createClient();
    const before = check(await supabase.from('blog_posts').select('*').eq('id', id).maybeSingle());
    if (!before) throw new FormError('Post not found.');
    // Captured before the delete: blog_post_tags rows cascade away with the post.
    const tags = await tagNames(supabase, id);
    check(await supabase.from('blog_posts').delete().eq('id', id));
    await writeAudit(user.id, 'delete', 'blog_post', id, { ...before, tags }, null);
    return `Deleted ${before.title}.`;
  });
}

// ---------------------------------------------------------------------------
// Blog categories
// ---------------------------------------------------------------------------

export async function saveBlogCategory(fd: FormData) {
  const user = await requireRole('editor');
  await runAndReturn('/admin/blog/categories', async () => {
    const supabase = await createClient();
    const id = uuid(fd, 'id');
    const row = {
      name: required(fd, 'name', 'Name', 120),
      slug: slugFrom(fd),
      description: text(fd, 'description', 1000),
      sort_order: num(fd, 'sort_order', 'Sort order') ?? 0,
      seo_title: text(fd, 'seo_title', 200),
      seo_description: text(fd, 'seo_description', 300),
    };

    if (id) {
      const before = check(
        await supabase.from('blog_categories').select('*').eq('id', id).maybeSingle(),
      );
      if (!before) throw new FormError('Category not found.');
      const after = check(
        await supabase.from('blog_categories').update(row).eq('id', id).select('*').maybeSingle(),
      );
      await writeAudit(user.id, 'update', 'blog_category', id, before, after);
      return `Saved ${row.name}.`;
    }
    const after = check(await supabase.from('blog_categories').insert(row).select('*').single());
    await writeAudit(user.id, 'create', 'blog_category', after.id, null, after);
    return `Added ${row.name}.`;
  });
}

export async function deleteBlogCategory(fd: FormData) {
  const user = await requireRole('editor');
  await runAndReturn('/admin/blog/categories', async () => {
    const supabase = await createClient();
    const id = uuid(fd, 'id');
    if (!id) throw new FormError('Nothing selected.');
    const before = check(
      await supabase.from('blog_categories').select('*').eq('id', id).maybeSingle(),
    );
    if (!before) throw new FormError('Category not found.');
    // blog_posts.category_id is "on delete set null", so deleting would silently
    // uncategorise posts. Drafts count too: editors see them through RLS.
    const { count } = await supabase
      .from('blog_posts')
      .select('id', { count: 'exact', head: true })
      .eq('category_id', id);
    if (count) throw new FormError(`${before.name} is used by ${count} post(s). Move them first.`);
    check(await supabase.from('blog_categories').delete().eq('id', id));
    await writeAudit(user.id, 'delete', 'blog_category', id, before, null);
    return `Deleted ${before.name}.`;
  });
}

// ---------------------------------------------------------------------------
// Authors shown on posts
// ---------------------------------------------------------------------------

export async function saveBlogAuthor(fd: FormData) {
  const user = await requireRole('editor');
  await runAndReturn('/admin/blog/authors', async () => {
    const supabase = await createClient();
    const id = uuid(fd, 'id');
    const link = text(fd, 'profile_url', 500);
    if (link && !/^https:\/\/[^\s/]+\.[^\s/]+/i.test(link)) {
      throw new FormError('The profile link must start with https://.');
    }
    const row = {
      name: required(fd, 'name', 'Name', 120),
      role: text(fd, 'role', 120),
      bio: text(fd, 'bio', 600),
      photo_id: uuid(fd, 'photo_id'),
      profile_url: link,
      is_active: bool(fd, 'is_active'),
    };
    const before = id
      ? check(await supabase.from('blog_authors').select('*').eq('id', id).maybeSingle())
      : null;
    if (id && !before) throw new FormError('Author not found.');
    const after = check(
      id
        ? await supabase.from('blog_authors').update(row).eq('id', id).select('*').single()
        : await supabase.from('blog_authors').insert(row).select('*').single(),
    );
    await writeAudit(user.id, id ? 'update' : 'create', 'blog_author', after.id, before, after);
    return `${id ? 'Saved' : 'Added'} ${row.name}.`;
  });
}

export async function deleteBlogAuthor(fd: FormData) {
  const user = await requireRole('editor');
  await runAndReturn('/admin/blog/authors', async () => {
    const supabase = await createClient();
    const id = uuid(fd, 'id');
    if (!id) throw new FormError('Nothing selected.');
    const before = check(
      await supabase.from('blog_authors').select('*').eq('id', id).maybeSingle(),
    );
    if (!before) throw new FormError('Author not found.');
    // The post would quietly change its byline to the founder's.
    const { count } = await supabase
      .from('blog_posts')
      .select('id', { count: 'exact', head: true })
      .eq('byline_author_id', id);
    if (count) {
      throw new FormError(`${before.name} is the author of ${count} post(s). Change those first.`);
    }
    check(await supabase.from('blog_authors').delete().eq('id', id));
    await writeAudit(user.id, 'delete', 'blog_author', id, before, null);
    return `Deleted ${before.name}.`;
  });
}
