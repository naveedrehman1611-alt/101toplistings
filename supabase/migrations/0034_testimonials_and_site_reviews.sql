-- 0034 — testimonials, reviews of the website, footer settings
--
-- 1. testimonials: what companies we worked with say. Written by staff only,
--    shown on the home page.
--
-- 2. site_reviews: what a person adding a listing thinks of this website. One
--    per person, approved by staff. Nothing but the average and the number of
--    approved ones is public, through site_rating(). Separate from reviews,
--    which are about a business, and from testimonials.
--
-- 3. Settings the footer needs, and the switch for the review step.
--
-- Safe to re-run. Runs as-is in the Supabase SQL Editor.

begin;

create table if not exists testimonials (
  id           uuid primary key default gen_random_uuid(),
  person_name  text not null check (length(trim(person_name)) between 1 and 120),
  quote        text not null check (length(trim(quote)) between 1 and 1000),
  rating       smallint not null default 5 check (rating between 1 and 5),
  company_name text,
  company_url  text,
  company_does text,
  photo_id     uuid references media(id) on delete set null,
  logo_id      uuid references media(id) on delete set null,
  is_published boolean not null default true,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists testimonials_shown_idx on testimonials(sort_order) where is_published;

create table if not exists site_reviews (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references profiles(id) on delete cascade,
  listing_id   uuid references listings(id) on delete set null,
  author_name  text,
  rating       smallint not null check (rating between 1 and 5),
  body         text check (length(body) <= 500),
  status       review_status not null default 'pending',
  moderated_by uuid references profiles(id) on delete set null,
  moderated_at timestamptz,
  created_at   timestamptz not null default now(),
  unique (user_id)
);

create index if not exists site_reviews_status_idx on site_reviews(status, created_at desc);

drop trigger if exists testimonials_updated_touch on testimonials;
create trigger testimonials_updated_touch before update on testimonials
  for each row execute function touch_updated_at();

alter table testimonials enable row level security;
alter table site_reviews enable row level security;

drop policy if exists testimonials_public_read on testimonials;
create policy testimonials_public_read on testimonials
  for select using (is_published or has_min_role('editor'));

drop policy if exists testimonials_editor_write on testimonials;
create policy testimonials_editor_write on testimonials
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

drop policy if exists site_reviews_own_read on site_reviews;
create policy site_reviews_own_read on site_reviews
  for select using (user_id = auth.uid());

-- Always starts as pending: nobody can approve their own.
drop policy if exists site_reviews_own_insert on site_reviews;
create policy site_reviews_own_insert on site_reviews
  for insert with check (
    user_id = auth.uid() and status = 'pending'
    and moderated_by is null and moderated_at is null);

drop policy if exists site_reviews_staff_all on site_reviews;
create policy site_reviews_staff_all on site_reviews
  for all using (has_min_role('moderator')) with check (has_min_role('moderator'));

grant select on testimonials to anon;
revoke all on site_reviews from anon;
grant select, insert, update, delete on testimonials, site_reviews to authenticated;

create or replace function site_rating()
returns table (average numeric, total bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select avg(r.rating), count(*) from public.site_reviews r where r.status = 'approved'
$$;

revoke all on function site_rating() from public;
grant execute on function site_rating() to anon, authenticated;

insert into settings (key, value, "group") values
  ('footer.about', to_jsonb('A business directory and SEO services for businesses worldwide. Connecting customers with trusted local businesses.'::text), 'footer'),
  ('contact.phone', to_jsonb('+923077139528'::text), 'contact'),
  ('contact.whatsapp', to_jsonb('+923077139528'::text), 'contact'),
  ('site_reviews.ask', 'true'::jsonb, 'general')
on conflict (key) do nothing;

commit;

notify pgrst, 'reload schema';
