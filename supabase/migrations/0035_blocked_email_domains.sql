-- 0035 — email domains that listings may not use
--
-- Checking that a domain exists does not stop someone who registers their own
-- to send junk listings, so staff can block a domain by name. Only staff can
-- read the list; the listing form asks email_domain_blocked(), which answers
-- yes or no. A blocked domain covers its subdomains. Existing listings are not
-- touched.
--
-- Safe to re-run. Runs as-is in the Supabase SQL Editor.

begin;

create table if not exists blocked_email_domains (
  domain     text primary key
             check (domain = lower(domain) and domain ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' and length(domain) <= 253),
  note       text check (length(note) <= 200),
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table blocked_email_domains enable row level security;

drop policy if exists blocked_email_domains_staff_all on blocked_email_domains;
create policy blocked_email_domains_staff_all on blocked_email_domains
  for all using (has_min_role('moderator')) with check (has_min_role('moderator'));

revoke all on blocked_email_domains from anon;
grant select, insert, update, delete on blocked_email_domains to authenticated;

create or replace function email_domain_blocked(p_domain text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocked_email_domains b
    where lower(p_domain) = b.domain
       or right(lower(p_domain), length(b.domain) + 1) = '.' || b.domain
  )
$$;

revoke all on function email_domain_blocked(text) from public, anon;
grant execute on function email_domain_blocked(text) to authenticated;

commit;

notify pgrst, 'reload schema';
