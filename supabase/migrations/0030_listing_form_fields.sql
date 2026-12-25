-- 0030 — fields and drafts for the new listing form
--
-- 1. listings gets the form's new fields. All may stay empty, so every listing
--    already on the site keeps working; what is required is checked by the form
--    and the server, not here. requested_* hold the place a client typed under
--    "Other": only staff use them, to pick or add the right city.
--
-- 2. public_listings, which every public page reads, gets services, the Google
--    Maps link and the WhatsApp number with its digits masked. The full number
--    and requested_* are left out on purpose.
--
-- 3. A client may save a draft and submit it later. Owners still can never
--    approve, verify or feature their own listing.
--
-- Safe to re-run: every statement replaces or checks before it adds.
-- Runs as-is in the Supabase SQL Editor.

begin;

-- 1 -------------------------------------------------------------------------

alter table listings
  add column if not exists whatsapp          text,
  add column if not exists services          text[] not null default '{}',
  add column if not exists google_maps_url   text,
  add column if not exists requested_country text,
  add column if not exists requested_region  text,
  add column if not exists requested_city    text;

alter table listings drop constraint if exists listings_services_max;
alter table listings add constraint listings_services_max check (cardinality(services) <= 15);

-- 2 -------------------------------------------------------------------------

-- The same rule as maskPhone() in src/lib/phone.ts: the first four digits stay,
-- never more than half of them, and every later digit becomes a dot.
create or replace function public.mask_phone(p_phone text)
returns text
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  visible integer := least(4, length(regexp_replace(p_phone, '\D', '', 'g')) / 2);
  seen    integer := 0;
  result  text := '';
  ch      text;
begin
  foreach ch in array coalesce(string_to_array(p_phone, null), '{}') loop
    if ch ~ '[0-9]' then
      seen := seen + 1;
      result := result || case when seen <= visible then ch else '•' end;
    else
      result := result || ch;
    end if;
  end loop;
  return nullif(trim(result), '');
end;
$$;

-- "create or replace" may only add columns at the end, which is all this does.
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
    l.social_links, l.is_featured,
    l.rating_average, l.review_count,
    l.seo_title, l.seo_description,
    l.verification,
    l.published_at, l.created_at, l.updated_at,
    l.services, l.google_maps_url,
    public.mask_phone(l.whatsapp) as whatsapp_masked
  from listings l
  where l.status = 'approved';

-- 3 -------------------------------------------------------------------------

drop policy if exists listings_owner_insert on listings;

create policy listings_owner_insert on listings
  for insert with check (
    owner_user_id = auth.uid()
    and status in ('draft', 'pending')
    and verification = 'unverified'
    and not is_featured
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
  );

-- Amenities of a listing that is not live yet: its owner and staff must see
-- what they ticked when they open the form again.
drop policy if exists listing_amenities_read on listing_amenities;

create policy listing_amenities_read on listing_amenities
  for select using (exists (
    select 1 from listings l where l.id = listing_id
      and (l.status = 'approved' or l.owner_user_id = auth.uid() or has_min_role('moderator'))));

commit;

-- PostgREST learns about the new columns at once.
notify pgrst, 'reload schema';
