-- R22, R26 and R28: featured listings first, a limit on messages, functions and
-- a table closed to visitors, and social links shown only on a paid plan.
-- Re-runnable: create or replace, drop if exists, and guarded column setup.

begin;

-- ===========================================================================
-- 1. R22: a paid listing stands first in its category, city and search results
-- ===========================================================================
-- Identical to 0021 except for the default order. A visitor who picks Rating,
-- Nearest, Oldest or A to Z still gets exactly that order.
create or replace function search_listings(
  p_query       text default null,
  p_category_id uuid default null,
  p_country_id  uuid default null,
  p_region_id   uuid default null,
  p_city_id     uuid default null,
  p_area_id     uuid default null,
  p_lat         double precision default null,
  p_lng         double precision default null,
  p_radius_km   double precision default null,
  p_min_rating  numeric default null,
  p_sort        listing_sort default 'newest',
  p_limit       integer default 20,
  p_offset      integer default 0
)
returns table (
  id             uuid,
  slug           text,
  name           text,
  tagline        text,
  category_id    uuid,
  city_id        uuid,
  latitude       double precision,
  longitude      double precision,
  rating_average numeric,
  review_count   integer,
  is_featured    boolean,
  published_at   timestamptz,
  distance_km    double precision,
  total_count    bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_query  text := nullif(btrim(p_query), '');
  v_origin geography;
  v_where  text := 'l.status = ''approved''';
  v_order  text;
  v_total  bigint;
begin
  if p_lat is not null and p_lng is not null then
    v_origin := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
  end if;

  -- Parameter slots: $1 keyword pattern, $2 category, $3 country, $4 region,
  -- $5 city, $6 area, $7 origin, $8 radius metres, $9 min rating.
  if v_query is not null then
    -- Must match the listings_search_trgm_idx expression exactly.
    v_where := v_where || ' and (coalesce(l.name,'''') || '' '' || coalesce(l.tagline,'''')'
                       || ' || '' '' || coalesce(l.description,'''')) ilike $1';
  end if;
  if p_category_id is not null then
    -- A parent category also matches listings filed under its children. The
    -- subquery is planned per call like the rest of this WHERE clause, and
    -- category_id = any(...) can still use listings_category_recent_idx.
    v_where := v_where || ' and (l.category_id = any(array(select c.id from categories c'
                       || ' where c.id = $2 or c.parent_id = $2))'
                       || ' or l.subcategory_id = $2)';
  end if;
  if p_country_id is not null then v_where := v_where || ' and l.country_id = $3'; end if;
  if p_region_id  is not null then v_where := v_where || ' and l.region_id = $4';  end if;
  if p_city_id    is not null then v_where := v_where || ' and l.city_id = $5';    end if;
  if p_area_id    is not null then v_where := v_where || ' and l.area_id = $6';    end if;
  if p_min_rating is not null then v_where := v_where || ' and l.rating_average >= $9'; end if;
  -- A listing with no geo is excluded when a radius is requested: an unknown
  -- distance cannot be asserted to be inside it.
  if p_radius_km is not null and v_origin is not null then
    v_where := v_where || ' and st_dwithin(l.geo, $7, $8)';
  end if;

  v_order := case p_sort
    when 'nearest' then
      case when v_origin is not null then 'l.geo <-> $7 nulls last, l.id' else 'l.id' end
    when 'rating'       then 'l.rating_average desc nulls last, l.id'
    when 'alphabetical' then 'lower(l.name), l.id'
    when 'oldest'       then 'l.published_at asc nulls last, l.id'
    else                     'l.is_featured desc, l.published_at desc nulls last, l.id'
  end;

  execute 'select count(*) from listings l where ' || v_where
     into v_total
    using '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%',
          p_category_id, p_country_id, p_region_id, p_city_id, p_area_id,
          v_origin, p_radius_km * 1000.0, p_min_rating;

  if v_total = 0 then
    return;
  end if;

  return query execute
    'select l.id, l.slug, l.name, l.tagline, l.category_id, l.city_id,'
    || ' l.latitude, l.longitude, l.rating_average::numeric, l.review_count,'
    || ' l.is_featured, l.published_at,'
    || ' case when $7 is not null and l.geo is not null'
    || '      then st_distance(l.geo, $7) / 1000.0 end,'
    || ' $10'
    || ' from listings l where ' || v_where
    || ' order by ' || v_order
    || ' limit $11 offset $12'
    using '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%',
          p_category_id, p_country_id, p_region_id, p_city_id, p_area_id,
          v_origin, p_radius_km * 1000.0, p_min_rating,
          v_total,
          least(greatest(coalesce(p_limit, 20), 0), 100),
          greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- ===========================================================================
-- 2. R26: at most 5 messages an hour from one email address
-- ===========================================================================
-- In the database rather than the app, because form_submissions accepts inserts
-- straight from the public API. The app shows the message below to the visitor.
create index if not exists form_submissions_email_idx
  on form_submissions (lower(btrim(payload ->> 'email')), created_at desc);

create or replace function limit_form_submissions()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_email constant text := lower(btrim(coalesce(new.payload ->> 'email', '')));
begin
  if v_email = '' then
    -- A report may be anonymous; every other form asks for an address.
    if new.form_type = 'contact' then
      raise exception 'Please write your email address.' using errcode = 'P0001';
    end if;
    return new;
  end if;
  -- One at a time per address, so messages sent together are counted too.
  perform pg_advisory_xact_lock(hashtextextended('form_submissions:' || v_email, 0));
  if (select count(*) from form_submissions f
       where lower(btrim(f.payload ->> 'email')) = v_email
         and f.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'You have sent several messages already. Please try again in an hour, or message us on WhatsApp.'
      using errcode = 'P0001';
  end if;
  -- The clock is ours: a sender must not be able to backdate a message.
  new.created_at := now();
  return new;
end;
$$;

revoke all on function limit_form_submissions() from public, anon, authenticated;

drop trigger if exists form_submissions_limit on form_submissions;
create trigger form_submissions_limit
  before insert on form_submissions
  for each row execute function limit_form_submissions();

-- ===========================================================================
-- 3. R26: internal functions and PostGIS's own table are closed to visitors
-- ===========================================================================
-- Both are trigger bodies. A trigger keeps working without this right.
revoke execute on function handle_new_user()       from public, anon, authenticated;
revoke execute on function recalc_listing_rating() from public, anon, authenticated;

-- spatial_ref_sys belongs to the platform, which gave visitors the right to
-- write to it; the revoke in 0009 could not take that back. Distance searches
-- read this table, so an emptied one would break them. The owner of the
-- database may add a trigger, and that is enough to refuse every write.
create or replace function refuse_visitor_write()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if current_user in ('anon', 'authenticated') then
    raise exception 'This table is read only.' using errcode = '42501';
  end if;
  return null;
end;
$$;

revoke all on function refuse_visitor_write() from public, anon, authenticated;

do $$
begin
  if to_regclass('public.spatial_ref_sys') is null then return; end if;
  drop trigger if exists spatial_ref_sys_read_only on public.spatial_ref_sys;
  create trigger spatial_ref_sys_read_only
    before insert or update or delete or truncate on public.spatial_ref_sys
    for each statement execute function public.refuse_visitor_write();
exception when insufficient_privilege then
  raise notice 'spatial_ref_sys was left as it is: %', sqlerrm;
end;
$$;

-- ===========================================================================
-- 4. R28: social links are public only where our team switched them on
-- ===========================================================================
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'listings' and column_name = 'show_social'
  ) then
    alter table public.listings add column show_social boolean not null default false;
    -- Only when the column is new, so a later run never undoes a choice.
    update public.listings set show_social = true where is_featured;
  end if;
end;
$$;

-- The public pages read this view, so a link that is switched off never
-- reaches them. Same columns, in the same order, as 0030.
create or replace view public_listings
with (security_invoker = true)
as
  select
    l.id, l.slug, l.name, l.tagline, l.description,
    l.category_id, l.subcategory_id,
    l.phone_primary, l.phone_secondary, l.email, l.website,
    l.address, l.postal_code,
    l.country_id, l.region_id, l.city_id, l.area_id,
    l.latitude, l.longitude, l.geo,
    case when l.show_social then l.social_links else '[]'::jsonb end as social_links,
    l.is_featured,
    l.rating_average, l.review_count,
    l.seo_title, l.seo_description,
    l.verification,
    l.published_at, l.created_at, l.updated_at,
    l.services, l.google_maps_url,
    public.mask_phone(l.whatsapp) as whatsapp_masked
  from listings l
  where l.status = 'approved';

-- An owner cannot switch it on: the same rule as is_featured.
drop policy if exists listings_owner_insert on listings;

create policy listings_owner_insert on listings
  for insert with check (
    owner_user_id = auth.uid()
    and status in ('draft', 'pending')
    and verification = 'unverified'
    and not is_featured
    and not show_social
  );

drop policy if exists listings_owner_update on listings;

create policy listings_owner_update on listings
  for update
  using (owner_user_id = auth.uid())
  with check (
    owner_user_id = auth.uid()
    and (
      status = (select l.status from listings l where l.id = listings.id)
      or (
        status = 'pending'
        and (select l.status from listings l where l.id = listings.id) in ('draft', 'rejected')
      )
    )
    and verification = (select l.verification from listings l where l.id = listings.id)
    and is_featured  = (select l.is_featured  from listings l where l.id = listings.id)
    and show_social  = (select l.show_social  from listings l where l.id = listings.id)
  );

commit;

-- PostgREST learns about the new column at once.
notify pgrst, 'reload schema';
