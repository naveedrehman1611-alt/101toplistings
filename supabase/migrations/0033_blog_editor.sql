-- 0033 — blog editor
--
-- 1. blog_posts keeps the new editor's article in content (jsonb). body stays
--    as it is: a post whose content is empty is still shown from body, and the
--    old text is there if it is ever needed again.
--
-- 2. blog_authors: the author shown on the page. profiles are sign-in accounts
--    and closed to the public, so the public name, photo and bio live here.
--    blog_posts.author_id still records which account created the post.
--
-- 3. blog_related_posts (chosen by the editor) and blog_snippets (reusable
--    blocks).
--
-- 4. blog_uses_of_media(): which posts use an image.
--
-- Safe to re-run. Runs as-is in the Supabase SQL Editor.

begin;

create table if not exists blog_authors (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) between 1 and 120),
  role        text,
  bio         text,
  photo_id    uuid references media(id) on delete set null,
  profile_url text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists blog_related_posts (
  post_id         uuid not null references blog_posts(id) on delete cascade,
  related_post_id uuid not null references blog_posts(id) on delete cascade,
  sort_order      integer not null default 0,
  primary key (post_id, related_post_id),
  check (post_id <> related_post_id)
);

create index if not exists blog_related_posts_related_idx on blog_related_posts(related_post_id);

create table if not exists blog_snippets (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) between 1 and 120),
  content    jsonb not null,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table blog_posts
  add column if not exists content          jsonb,
  add column if not exists og_image_id      uuid references media(id) on delete set null,
  add column if not exists byline_author_id uuid references blog_authors(id) on delete set null,
  add column if not exists focus_keyword    text;

create index if not exists blog_posts_byline_author_idx on blog_posts(byline_author_id);

drop trigger if exists blog_authors_updated_touch on blog_authors;
create trigger blog_authors_updated_touch before update on blog_authors
  for each row execute function touch_updated_at();

drop trigger if exists blog_snippets_updated_touch on blog_snippets;
create trigger blog_snippets_updated_touch before update on blog_snippets
  for each row execute function touch_updated_at();

alter table blog_authors       enable row level security;
alter table blog_related_posts enable row level security;
alter table blog_snippets      enable row level security;

drop policy if exists blog_authors_public_read on blog_authors;
create policy blog_authors_public_read on blog_authors
  for select using (true);

drop policy if exists blog_authors_editor_write on blog_authors;
create policy blog_authors_editor_write on blog_authors
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

drop policy if exists blog_related_posts_read on blog_related_posts;
create policy blog_related_posts_read on blog_related_posts
  for select using (exists (
    select 1 from blog_posts b where b.id = post_id and (b.is_published or has_min_role('editor'))));

drop policy if exists blog_related_posts_write on blog_related_posts;
create policy blog_related_posts_write on blog_related_posts
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

drop policy if exists blog_snippets_editor_all on blog_snippets;
create policy blog_snippets_editor_all on blog_snippets
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

grant select on blog_authors, blog_related_posts to anon;
grant select, insert, update, delete on blog_authors, blog_related_posts, blog_snippets to authenticated;

-- Titles of the posts and names of the saved blocks that use an image, so the
-- media library can refuse to delete it. Runs with the caller's own rights.
create or replace function blog_uses_of_media(p_media uuid)
returns setof text
language sql
stable
security invoker
set search_path = ''
as $$
  select b.title from public.blog_posts b
   where b.cover_image_id = p_media
      or b.og_image_id = p_media
      or b.content::text like '%"' || p_media::text || '"%'
  union all
  select s.name from public.blog_snippets s
   where s.content::text like '%"' || p_media::text || '"%'
$$;

revoke all on function blog_uses_of_media(uuid) from public, anon;
grant execute on function blog_uses_of_media(uuid) to authenticated;

commit;

notify pgrst, 'reload schema';
