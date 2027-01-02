-- 0036 — settings for reviews of the website
--
-- site_reviews.stars_required: whether the listing form insists on stars. It
-- is separate from site_reviews.ask (0034), which shows or hides the step.
-- site_reviews.trustpilot_url: our Trustpilot page, linked from the home page
-- badge and the approval email. Blank means no link.
--
-- Safe to re-run. Runs as-is in the Supabase SQL Editor.

insert into settings (key, value, "group") values
  ('site_reviews.stars_required', 'false'::jsonb, 'general'),
  ('site_reviews.trustpilot_url', to_jsonb(''::text), 'general')
on conflict (key) do nothing;
