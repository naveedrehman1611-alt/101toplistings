-- 0042 — pages made in the admin, and the settings of the pages in the code
--
-- 1. custom_pages: whole pages written in Admin → Pages. A page can be made
--    inside another one, and its address is always built from that place, so
--    moving or renaming a page moves the pages inside it and leaves a redirect
--    at every old address in the same transaction.
-- 2. site_page_settings: what the page manager adds to a page that is part of
--    the code. No row means the page is exactly as the code makes it.
-- 3. custom_page_versions: earlier states of a page. The last ten are kept, and
--    a state marked is_original is never removed.
-- 4. page_previews: the unsaved page a person is looking at in the preview.
-- 5. keyword_ok: two pages that may share a keyword.
-- 6. menu_items.page_id: the header link of such a page.
--
-- Safe to re-run. Runs as-is in the Supabase SQL Editor.

begin;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists site_page_settings (
  route               text primary key check (route ~ '^/'),
  -- Its address, when it is no longer the route itself.
  path                text unique check (path ~ '^(/[a-z0-9]+(-[a-z0-9]+)*)+$'),
  short_name          text check (length(short_name) <= 60),
  layout              jsonb,
  short_answer        jsonb,
  links               jsonb not null default '[]',
  design              jsonb,
  hero_image_id       uuid references media(id) on delete set null,
  hero_phone_image_id uuid references media(id) on delete set null,
  hero_alt            text not null default '' check (length(hero_alt) <= 300),
  hero_place          text check (hero_place in ('none', 'behind', 'right', 'above')),
  hero_focus_x        smallint not null default 50 check (hero_focus_x between 0 and 100),
  hero_focus_y        smallint not null default 50 check (hero_focus_y between 0 and 100),
  hero_dark           smallint not null default 60 check (hero_dark between 0 and 90),
  focus_keyword       text check (length(focus_keyword) <= 100),
  other_keywords      text[] not null default '{}',
  first_hand          boolean not null default false,
  faq_schema          boolean not null default true,
  locked              boolean not null default false,
  deleted_at          timestamptz,
  redirect_to         text check (length(redirect_to) <= 1000),
  updated_by          uuid references profiles(id) on delete set null,
  updated_at          timestamptz not null default now(),
  -- A removed page always sends its visitors somewhere.
  check (deleted_at is null or redirect_to is not null)
);

create table if not exists custom_pages (
  id                  uuid primary key default gen_random_uuid(),
  -- The page's own part of the address; path is made from it and the parent.
  slug                text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  path                text not null unique check (length(path) <= 300),
  -- Inside a page made here, inside a page of the site, or neither: a main page.
  parent_id           uuid references custom_pages(id) on delete restrict,
  parent_path         text check (parent_path ~ '^/[a-z0-9]'),
  show_on_parent      boolean not null default true,
  title               text not null default '' check (length(title) <= 200),
  kind                text not null default 'page' check (kind in ('page', 'landing')),
  content             jsonb not null default '{"type":"doc","content":[]}',
  short_answer        jsonb,
  links               jsonb not null default '[]',
  focus_keyword       text check (length(focus_keyword) <= 100),
  other_keywords      text[] not null default '{}',
  first_hand          boolean not null default false,
  faq_schema          boolean not null default true,
  seo_title           text check (length(seo_title) <= 200),
  seo_description     text check (length(seo_description) <= 400),
  og_image_id         uuid references media(id) on delete set null,
  noindex             boolean not null default false,
  design              jsonb,
  header_place        text not null default 'none' check (header_place in ('none', 'own', 'parent', 'link')),
  header_label        text check (length(header_label) <= 60),
  -- The footer column it stands in, by the column's key in site_content.
  footer_place        text check (footer_place in
    ('footer_quick_links', 'footer_core_services', 'footer_ai_services', 'footer_extra')),
  hero_image_id       uuid references media(id) on delete set null,
  hero_phone_image_id uuid references media(id) on delete set null,
  hero_alt            text not null default '' check (length(hero_alt) <= 300),
  hero_place          text not null default 'none' check (hero_place in ('none', 'behind', 'right', 'above')),
  hero_focus_x        smallint not null default 50 check (hero_focus_x between 0 and 100),
  hero_focus_y        smallint not null default 50 check (hero_focus_y between 0 and 100),
  hero_dark           smallint not null default 60 check (hero_dark between 0 and 90),
  schema_type         text not null default 'WebPage'
    check (schema_type in ('WebPage', 'CollectionPage', 'Service', 'Article')),
  schema_custom       jsonb,
  redirect_to         text check (length(redirect_to) <= 1000),
  redirect_code       smallint not null default 301 check (redirect_code in (301, 302)),
  status              text not null default 'draft' check (status in ('draft', 'published')),
  published_at        timestamptz,
  created_by          uuid references profiles(id) on delete set null,
  updated_by          uuid references profiles(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (parent_id is null or parent_path is null),
  check (header_place <> 'parent' or parent_id is not null or parent_path is not null)
);

create index if not exists custom_pages_parent_idx on custom_pages(parent_id);
create index if not exists custom_pages_parent_path_idx on custom_pages(parent_path);

create table if not exists custom_page_versions (
  id          uuid primary key default gen_random_uuid(),
  page_id     uuid references custom_pages(id) on delete cascade,
  route       text,
  data        jsonb not null,
  is_original boolean not null default false,
  saved_by    uuid references profiles(id) on delete set null,
  saved_at    timestamptz not null default now(),
  check ((page_id is null) <> (route is null))
);
create index if not exists custom_page_versions_page_idx on custom_page_versions(page_id, saved_at desc);
create index if not exists custom_page_versions_route_idx on custom_page_versions(route, saved_at desc);
create unique index if not exists custom_page_versions_original_idx
  on custom_page_versions(route) where is_original;

create table if not exists page_previews (
  user_id    uuid not null references profiles(id) on delete cascade,
  -- A custom page's id, "new" for one not saved yet, or a route of the site.
  page_key   text not null check (length(page_key) <= 200),
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, page_key)
);

create table if not exists keyword_ok (
  page_a     text not null,
  page_b     text not null,
  keyword    text not null,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (page_a, page_b),
  check (page_a < page_b)
);

alter table menu_items add column if not exists page_id uuid references custom_pages(id) on delete cascade;
create unique index if not exists menu_items_page_idx on menu_items(menu_id, page_id) where page_id is not null;

-- ---------------------------------------------------------------------------
-- Addresses
-- ---------------------------------------------------------------------------

-- A page went from one address to another: the old one leads there, and so does
-- everything that led to the old one. The new address opens the page itself, so
-- a redirect standing on it goes.
create or replace function move_address(p_from text, p_to text)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if p_from is null or p_to is null or p_from = p_to then
    return;
  end if;
  delete from redirects where source = p_to;
  update redirects set destination = p_to where destination = p_from;
  insert into redirects (source, destination, status_code)
  values (p_from, p_to, 301)
  on conflict (source) do update set destination = excluded.destination, status_code = 301;
end;
$$;
revoke all on function move_address(text, text) from public, anon;
grant execute on function move_address(text, text) to authenticated;

create or replace function custom_pages_before()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_base   text;
  v_parent custom_pages%rowtype;
  v_up     uuid;
  v_depth  int := 0;
  v_live   int;
begin
  if tg_op = 'DELETE' then
    select count(*) into v_live from custom_pages where parent_id = old.id;
    if v_live > 0 then
      raise exception 'There are % page(s) inside this page. Move or delete them first.', v_live;
    end if;
    return old;
  end if;

  if new.parent_id is not null then
    -- A page cannot stand inside itself, however far down.
    v_up := new.parent_id;
    while v_up is not null loop
      if v_up = new.id then
        raise exception 'A page cannot be placed inside itself or inside one of its own pages.';
      end if;
      v_depth := v_depth + 1;
      if v_depth > 6 then
        raise exception 'Pages can be at most 6 levels deep.';
      end if;
      select parent_id into v_up from custom_pages where id = v_up;
    end loop;
    select * into v_parent from custom_pages where id = new.parent_id;
    if new.status = 'published' and v_parent.status <> 'published' then
      raise exception 'Publish the main page “%” first.', v_parent.title;
    end if;
    v_base := v_parent.path;
  elsif new.parent_path is not null then
    select coalesce(path, route) into v_base from site_page_settings where route = new.parent_path;
    v_base := coalesce(v_base, new.parent_path);
  end if;
  new.path := coalesce(v_base, '') || '/' || new.slug;

  if new.status = 'published' then
    if trim(new.title) = '' then
      raise exception 'Give the page a title before publishing it.';
    end if;
    new.published_at := coalesce(new.published_at, now());
  elsif tg_op = 'UPDATE' and old.status = 'published' then
    select count(*) into v_live from custom_pages where parent_id = new.id and status = 'published';
    if v_live > 0 then
      raise exception 'There are % live page(s) inside this page. Take them back to draft first.', v_live;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists custom_pages_place on custom_pages;
create trigger custom_pages_place before insert or update or delete on custom_pages
  for each row execute function custom_pages_before();

create or replace function custom_pages_moved()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.path is distinct from old.path then
    -- Nobody has seen the old address of a page that was never published.
    if old.published_at is not null then
      perform move_address(old.path, new.path);
    end if;
    update menu_items set url = new.path where page_id = new.id;
    -- Runs this trigger again for each page inside it, all the way down.
    update custom_pages set slug = slug where parent_id = new.id;
  end if;
  return null;
end;
$$;

drop trigger if exists custom_pages_move on custom_pages;
create trigger custom_pages_move after update on custom_pages
  for each row execute function custom_pages_moved();

create or replace function site_page_settings_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_old text;
  v_new text := coalesce(new.path, new.route);
begin
  if tg_op = 'INSERT' then
    if (new.path is not null or new.locked or new.deleted_at is not null or new.redirect_to is not null)
       and not has_min_role('admin') and auth.uid() is not null then
      raise exception 'Only an admin can lock, move or remove a page.';
    end if;
    v_old := new.route;
  else
    if (new.path, new.locked, new.deleted_at, new.redirect_to)
         is distinct from (old.path, old.locked, old.deleted_at, old.redirect_to)
       and not has_min_role('admin') and auth.uid() is not null then
      raise exception 'Only an admin can lock, move or remove a page.';
    end if;
    v_old := coalesce(old.path, old.route);
  end if;
  if v_old <> v_new then
    perform move_address(v_old, v_new);
    update custom_pages set slug = slug where parent_path = new.route;
  end if;
  return null;
end;
$$;

drop trigger if exists site_page_settings_change on site_page_settings;
create trigger site_page_settings_change after insert or update on site_page_settings
  for each row execute function site_page_settings_guard();

-- Ten earlier states of each page, and the original.
create or replace function custom_page_versions_trim()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  delete from custom_page_versions
   where id in (
     select id from custom_page_versions
      where not is_original
        and page_id is not distinct from new.page_id
        and route is not distinct from new.route
      order by saved_at desc
      offset 10);
  return null;
end;
$$;

drop trigger if exists custom_page_versions_keep on custom_page_versions;
create trigger custom_page_versions_keep after insert on custom_page_versions
  for each row execute function custom_page_versions_trim();

-- ---------------------------------------------------------------------------
-- Who may read and write
-- ---------------------------------------------------------------------------

alter table custom_pages enable row level security;
alter table site_page_settings enable row level security;
alter table custom_page_versions enable row level security;
alter table page_previews enable row level security;
alter table keyword_ok enable row level security;

drop policy if exists custom_pages_public_read on custom_pages;
create policy custom_pages_public_read on custom_pages
  for select using (status = 'published' or has_min_role('editor'));
drop policy if exists custom_pages_editor_write on custom_pages;
create policy custom_pages_editor_write on custom_pages
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

drop policy if exists site_page_settings_public_read on site_page_settings;
create policy site_page_settings_public_read on site_page_settings for select using (true);
drop policy if exists site_page_settings_editor_write on site_page_settings;
create policy site_page_settings_editor_write on site_page_settings
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

drop policy if exists custom_page_versions_editor on custom_page_versions;
create policy custom_page_versions_editor on custom_page_versions
  for select using (has_min_role('editor'));
drop policy if exists custom_page_versions_add on custom_page_versions;
create policy custom_page_versions_add on custom_page_versions
  for insert with check (has_min_role('editor'));
-- The trim above runs as the person saving; an original is out of its reach.
drop policy if exists custom_page_versions_trim on custom_page_versions;
create policy custom_page_versions_trim on custom_page_versions
  for delete using (has_min_role('editor') and not is_original);

drop policy if exists page_previews_own on page_previews;
create policy page_previews_own on page_previews
  for all using (user_id = auth.uid() and has_min_role('editor'))
  with check (user_id = auth.uid() and has_min_role('editor'));

drop policy if exists keyword_ok_editor on keyword_ok;
create policy keyword_ok_editor on keyword_ok
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

-- The header link of a draft is not for visitors, not even in the data.
drop policy if exists menu_items_public_read on menu_items;
create policy menu_items_public_read on menu_items
  for select using (
    page_id is null
    or has_min_role('editor')
    or exists (select 1 from custom_pages p where p.id = page_id and p.status = 'published'));

revoke all on custom_pages, site_page_settings, custom_page_versions, page_previews, keyword_ok from anon;
grant select on custom_pages, site_page_settings to anon;
grant select, insert, update, delete on
  custom_pages, site_page_settings, custom_page_versions, page_previews, keyword_ok to authenticated;

commit;

notify pgrst, 'reload schema';
