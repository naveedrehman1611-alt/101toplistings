-- 0043 — what an editor may not do to a page of the website, and the first
--        keyword pair a person found fine
--
-- 1. 0042 stops an editor from locking, moving or removing a page of the
--    website. Deleting its row did the same by another way: it unlocked the
--    page, moved it back or brought it back. That now takes an admin too, and so
--    does any change to a page while it is locked.
-- 2. "Free SEO Audit" (the free form) and "SEO Audit Services" (the paid work)
--    have nearly the same keyword, and each has its own job.
--
-- Safe to re-run. Runs as-is in the Supabase SQL Editor.

begin;

create or replace function site_page_settings_locked()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if not has_min_role('admin') and auth.uid() is not null then
    if old.locked then
      raise exception 'This page is locked. An admin has to unlock it first.';
    end if;
    if tg_op = 'DELETE' and (old.path is not null or old.deleted_at is not null) then
      raise exception 'Only an admin can lock, move or remove a page.';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists site_page_settings_keep on site_page_settings;
create trigger site_page_settings_keep before update or delete on site_page_settings
  for each row execute function site_page_settings_locked();

insert into keyword_ok (page_a, page_b, keyword)
values ('/seo-audit', '/seo-services/seo-audit-services', 'free seo audit | seo audit services')
on conflict (page_a, page_b) do nothing;

commit;
