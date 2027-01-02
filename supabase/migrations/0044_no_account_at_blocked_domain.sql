-- 0044 — no new account with an email address at a blocked domain
--
-- 0035 keeps blocked domains out of listings only, so their owners could still
-- open an account and submit with another address. The check stands on
-- auth.users, so the sign-up form, Google and a direct call to the auth API all
-- meet it. Accounts that already exist are not touched and can still sign in.
--
-- Supabase Auth hides the reason from the website's own sign-up form ("Database
-- error saving new user"), so the form asks email_domain_blocked() for it. Its
-- visitors are not signed in, hence the grant to anon: the answer is yes or no
-- for one domain, never the list. The PT403 code gives the other ways in a 403
-- with the text below.
--
-- Safe to re-run. Runs as-is in the Supabase SQL Editor.

begin;

create or replace function refuse_blocked_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  domain text := lower(split_part(new.email, '@', -1));
begin
  if public.email_domain_blocked(domain) then
    raise exception 'Accounts with an email address at “%” are not accepted. Use another email address.', domain
      using errcode = 'PT403';
  end if;
  return new;
end;
$$;

revoke all on function refuse_blocked_account() from public, anon, authenticated;

create or replace trigger refuse_blocked_account
  before insert on auth.users
  for each row execute function refuse_blocked_account();

grant execute on function email_domain_blocked(text) to anon;

commit;
