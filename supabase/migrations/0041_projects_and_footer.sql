-- 0041 — completed projects, and the footer's data put in order
--
-- 1. projects: websites and SEO work we finished for clients, written by staff
--    and shown on /projects, the About page and the two service pages. The
--    first one goes in as a draft: it is public only when someone publishes it.
--
-- 2. Footer: "SEO Consulting" and the WhatsApp line stood in two places, the
--    sentence about Lahore was stored as an address, and two profile links were
--    missing or old. Each change is made only while the old value is still
--    there, so nothing an admin has changed since is lost.
--
-- Safe to re-run. Runs as-is in the Supabase SQL Editor.

begin;

create table if not exists projects (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name            text not null check (length(trim(name)) between 1 and 120),
  summary         text not null default '' check (length(summary) <= 300),
  client_name     text check (length(client_name) <= 120),
  website_url     text check (website_url ~* '^https?://'),
  cover_id        uuid references media(id) on delete set null,
  logo_id         uuid references media(id) on delete set null,
  -- Ids of media rows, in the order they are shown.
  gallery         uuid[] not null default '{}' check (cardinality(gallery) <= 12),
  client_text     text not null default '',
  need_text       text not null default '',
  web_line        text not null default '' check (length(web_line) <= 300),
  -- One point on each line.
  web_points      text not null default '',
  seo_line        text not null default '' check (length(seo_line) <= 300),
  seo_points      text not null default '',
  results         text not null default '',
  seo_title       text check (length(seo_title) <= 200),
  seo_description text check (length(seo_description) <= 400),
  on_web          boolean not null default false,
  on_seo          boolean not null default false,
  on_about        boolean not null default false,
  testimonial_id  uuid references testimonials(id) on delete set null,
  is_published    boolean not null default false,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists projects_shown_idx on projects(sort_order) where is_published;

drop trigger if exists projects_updated_touch on projects;
create trigger projects_updated_touch before update on projects
  for each row execute function touch_updated_at();

alter table projects enable row level security;

drop policy if exists projects_public_read on projects;
create policy projects_public_read on projects
  for select using (is_published or has_min_role('editor'));

drop policy if exists projects_editor_write on projects;
create policy projects_editor_write on projects
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

revoke all on projects from anon;
grant select on projects to anon;
grant select, insert, update, delete on projects to authenticated;

insert into projects (
  slug, name, summary, client_name, website_url, client_text, need_text,
  web_line, web_points, seo_line, seo_points, on_web, on_seo, on_about, sort_order)
values (
  'mr-medico',
  'Mr. Medico Learning Program',
  'An online book store and study guide for Pharm D students across Pakistan, planned, built and optimised by our team.',
  'Mr. Medico Learning Program',
  'https://www.mrmedicoedu.com/',
  'Mr. Medico Learning Program is a pharmacy education brand in Pakistan, founded in 2022 by Muneeb Ur Rehman. It publishes review books, notes and courses for Pharm D students.',
  'One website to sell books and courses, organise study material for all five Professional years, and be found on Google by Pharm D students.',
  'Book store, study guide, courses and customer accounts, built with Next.js.',
  E'An online book store with categories, search and sorting\nA Pharm D guide arranged by year and subject\nCourse pages, blog, community and collaboration pages\nCustomer accounts, cart and a dark theme\nA page for the Mr. Medico Android app',
  'Clear titles, clean addresses, a sitemap and schema, so students can find each book and subject on Google.',
  E'Own title and description on every main page\nClean addresses, such as /guide/third-professional/pathology\nXML sitemap, and canonical tags on inner pages\nOrganization, WebSite and breadcrumb schema\nUnfinished guide pages kept out of Google until they are ready',
  true, true, true, 10)
on conflict (slug) do nothing;

-- The footer. The new settings are added last, and mark this part as done.
do $$
declare
  v_links jsonb;
  v_quick jsonb;
begin
  if exists (select 1 from settings where key = 'contact.city') then
    return;
  end if;

  select data into v_quick from site_content where key = 'site.footer_quick_links';
  if v_quick is not null and jsonb_typeof(v_quick -> 'links') = 'array' then
    -- SEO Consulting stays in the services column.
    select coalesce(jsonb_agg(l order by n), '[]'::jsonb) into v_links
      from jsonb_array_elements(v_quick -> 'links') with ordinality as t(l, n)
     where l #>> '{link,href}' is distinct from '/seo-services/seo-consulting';
    if not exists (
      select 1 from site_content
       where key like 'site.footer%' and data -> 'links' @> '[{"link": {"href": "/pricing"}}]'
    ) then
      v_links := v_links || '[{"link": {"label": "Pricing", "href": "/pricing"}}]'::jsonb;
    end if;
    if not v_links @> '[{"link": {"href": "/projects"}}]' then
      v_links := v_links || '[{"link": {"label": "Our Projects", "href": "/projects"}}]'::jsonb;
    end if;
    update site_content
       set data = v_quick || jsonb_build_object('links', v_links, 'whatsapp_label', '')
     where key = 'site.footer_quick_links';
  end if;

  if exists (
    select 1 from settings
     where key = 'contact.address'
       and value = to_jsonb('Based in Lahore, Pakistan, serving clients worldwide.'::text)
  ) then
    insert into site_content (key, data, is_enabled)
    values ('site.footer',
            '{"no_address": "Based in Lahore, Pakistan, serving clients worldwide."}', true)
    on conflict (key) do update set data = site_content.data || excluded.data;
    update settings set value = to_jsonb(''::text) where key = 'contact.address';
  end if;

  update settings
     set value = to_jsonb('https://www.linkedin.com/in/naveed-ur-rehman-seo/'::text)
   where key = 'social.linkedin' and coalesce(value #>> '{}', '') = '';

  update site_content
     set data = jsonb_set(data, '{profile_url}',
                          to_jsonb('https://www.linkedin.com/in/naveed-ur-rehman-seo/'::text))
   where key = 'about.founder'
     and rtrim(data ->> 'profile_url', '/') = 'https://www.linkedin.com/in/naveedurrehman-seo';

  insert into settings (key, value, "group") values
    ('contact.city',    to_jsonb('Lahore'::text), 'contact'),
    ('contact.country', to_jsonb('PK'::text),     'contact');
end;
$$;

commit;

notify pgrst, 'reload schema';
