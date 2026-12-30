-- 0037 — the country code behind Russia's flag
--
-- The homepage draws each country's flag from countries.iso2. Russia was the
-- one country saved without a code. A code an admin has typed is kept.
--
-- Safe to re-run. Runs as-is in the Supabase SQL Editor.

update countries set iso2 = 'RU'
where slug = 'russia' and coalesce(trim(iso2), '') = '';
