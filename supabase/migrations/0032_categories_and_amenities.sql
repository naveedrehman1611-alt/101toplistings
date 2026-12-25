-- 0032 — Sports & Fitness subcategories, "Other" in every category, amenities
--
-- The listing form needs a subcategory for every business and a list of
-- amenities to tick. Sports & Fitness was the one top-level category without
-- subcategories, and a business that fits none can now choose "Other".
-- All of it is ordinary content: admin can rename or delete any row.
--
-- Safe to re-run: a slug that exists is left exactly as it is.

begin;

insert into categories (parent_id, slug, name, sort_order)
select p.id, c.slug, c.name, c.sort_order
  from (values
    ('gyms',              'Gyms',              10),
    ('fitness-centers',   'Fitness Centers',   20),
    ('martial-arts',      'Martial Arts',      30),
    ('personal-trainers', 'Personal Trainers', 40),
    ('yoga-pilates',      'Yoga & Pilates',    50),
    ('sports-clubs',      'Sports Clubs',      60),
    ('swimming-pools',    'Swimming Pools',    70),
    ('sports-shops',      'Sports Shops',      80)
  ) as c(slug, name, sort_order)
  join categories p on p.slug = 'sports-fitness'
on conflict (slug) do nothing;

-- Last in each category. The slug carries the category's, as slugs are unique.
insert into categories (parent_id, slug, name, sort_order)
select p.id, 'other-' || p.slug, 'Other', 1000
  from categories p
 where p.parent_id is null
on conflict (slug) do nothing;

insert into amenities (slug, name, icon, sort_order) values
  ('free-wi-fi',            'Free Wi-Fi',            'check_circle',  10),
  ('parking',               'Parking',               'check_circle',  20),
  ('wheelchair-accessible', 'Wheelchair accessible', 'check_circle',  30),
  ('air-conditioning',      'Air conditioning',      'check_circle',  40),
  ('restrooms',             'Restrooms',             'check_circle',  50),
  ('prayer-area',           'Prayer area',           'check_circle',  60),
  ('family-friendly',       'Family friendly',       'check_circle',  70),
  ('pet-friendly',          'Pet friendly',          'check_circle',  80),
  ('card-payments',         'Card payments',         'check_circle',  90),
  ('online-payments',       'Online payments',       'check_circle', 100),
  ('home-delivery',         'Home delivery',         'check_circle', 110),
  ('takeaway',              'Takeaway',              'check_circle', 120),
  ('online-booking',        'Online booking',        'check_circle', 130),
  ('walk-ins-welcome',      'Walk-ins welcome',      'check_circle', 140),
  ('free-consultation',     'Free consultation',     'check_circle', 150),
  ('emergency-service',     'Emergency service',     'check_circle', 160)
on conflict (slug) do nothing;

commit;
