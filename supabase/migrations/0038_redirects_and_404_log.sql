-- R18 and R19: old listing addresses keep working, and broken URLs are logged.
-- Re-runnable: create or replace, drop trigger if exists, guarded updates.

-- 1. A public listing whose address changes leaves a permanent redirect behind.
--    A trigger rather than app code, so it holds for every way a slug can change
--    and for moderators, who may edit listings but not redirects.
create or replace function listing_slug_redirect()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  old_path constant text := '/listing/' || old.slug;
  new_path constant text := '/listing/' || new.slug;
begin
  -- The new address is a page now, so nothing may redirect away from it.
  -- Changing A to B and back to A would loop without this.
  delete from redirects where source = new_path;
  -- Older addresses go straight to the new one instead of through this one.
  update redirects set destination = new_path where destination = old_path;
  insert into redirects (source, destination, status_code)
  values (old_path, new_path, 301)
  on conflict (source) do update
    set destination = excluded.destination, status_code = excluded.status_code;
  return null;
end;
$$;

revoke all on function listing_slug_redirect() from public, anon, authenticated;

drop trigger if exists listings_slug_redirect on listings;
create trigger listings_slug_redirect
  after update of slug on listings
  for each row
  -- Only an address the public could open is worth a redirect.
  when (old.slug is distinct from new.slug and old.status = 'approved' and new.status = 'approved')
  execute function listing_slug_redirect();

-- 2. The 404 log. Migration 0016 left it out because any visitor can ask for any
--    URL, which would let the table grow without end. This keeps it to 5,000
--    addresses: at the limit, the oldest one that was asked for only once goes.
--    Visitors can only run this function; the table itself stays closed to them.
create or replace function log_not_found(p_path text)
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  -- What follows "?" can hold personal details, so it is never stored.
  clean constant text := split_part(split_part(p_path, '?', 1), '#', 1);
begin
  if clean is null or clean !~ '^/' or length(clean) > 500 then
    return;
  end if;

  update not_found_log set hits = hits + 1, last_seen = now() where path = clean;
  if found then
    return;
  end if;

  if (select count(*) from not_found_log) >= 5000 then
    delete from not_found_log
     where path = (select path from not_found_log
                    order by (hits > 1), last_seen
                    limit 1);
  end if;

  insert into not_found_log (path) values (clean)
  on conflict (path) do update set hits = not_found_log.hits + 1, last_seen = now();
end;
$$;

revoke all on function log_not_found(text) from public;
grant execute on function log_not_found(text) to anon, authenticated;

-- 3. The default meta description no longer offers guest posting. A text that an
--    admin has already changed is left alone.
update settings
   set value = to_jsonb('Discover local businesses, list your business free, and grow online with SEO, local SEO, digital marketing and link building services.'::text)
 where key = 'seo.default_description'
   and value #>> '{}' ilike '%guest post%';
