-- full_setup.sql — every migration in supabase/migrations/, 0001 through 0044, in order.
--
-- For rebuilding an EMPTY database in one step (paste into the Supabase SQL Editor
-- and Run). It is not a migration and must not be run on a database that already
-- has this schema: the create type / create table statements would fail.
--
-- Wrapped in one transaction, so a failure part-way leaves the database untouched.
-- Regenerate after adding a migration: this header, then every file in order without its
-- own begin and commit, then one commit.

begin;


-- =====================================================================
-- 0001_extensions_and_enums.sql
-- =====================================================================

-- 0001 — extensions and enums
-- Locked stack: Supabase (PostgreSQL) + PostGIS (PROMPT.md §1.5, §7.5.4).

create extension if not exists "pgcrypto";      -- gen_random_uuid()
create extension if not exists "postgis";       -- §7.5.4 geographic queries
create extension if not exists "pg_trgm";       -- keyword search on name/description
create extension if not exists "unaccent";      -- accent-insensitive matching

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

-- §9.5.4 roles. Order matters: higher ordinal = more authority (see has_min_role()).
create type user_role as enum (
  'user',
  'business_owner',
  'moderator',
  'editor',
  'admin',
  'super_admin'
);

-- §7.5.2 listing lifecycle. The reference site exposes no status at all; the spec
-- requires approve/reject/suspend (§9.5.4), so the workflow is ours.
create type listing_status as enum ('draft', 'pending', 'approved', 'rejected', 'suspended');

create type verification_status as enum ('unverified', 'pending', 'verified', 'rejected');

create type review_status as enum ('pending', 'approved', 'rejected', 'flagged');

create type media_kind as enum ('cover', 'logo', 'gallery', 'blog_cover', 'og', 'generic');

-- Derived from the section orders observed across reference-analysis.md
-- sections 3a-3e. §9.5.2 requires this be derived, not invented.
create type section_type as enum (
  'hero_search',        -- home hero + search (3c)
  'stats_band',         -- home stats strip (3c)
  'value_props',        -- home 3-up "why" cards (3c)
  'featured_categories',-- home category grid (3c)
  'featured_listings',  -- home newest-listings grid (3c)
  'cta_banner',         -- home closing CTA panel (3c)
  'page_header',        -- archive H1 + intro + count (3b)
  'listing_grid',       -- paginated card grid (3b)
  'taxonomy_grid',      -- /categories, /regions card grids (3b)
  'subregion_chips',    -- region sub-region chip row (3b)
  'listing_hero',       -- detail cover + logo + meta (3a)
  'listing_about',      -- detail description (3a)
  'listing_gallery',    -- detail gallery (3a)
  'listing_hours',      -- detail opening hours table (3a)
  'listing_contact',    -- detail sticky contact card (3a)
  'listing_reviews',    -- detail reviews (3a)
  'related_listings',   -- detail related grid (3a)
  'listing_map',        -- NEW: §7.5.9, absent from the reference
  'blog_hero',          -- blog index hero (3d)
  'blog_sidebar',       -- blog browse/categories sidebar (3d)
  'blog_grid',          -- blog article grid (3d)
  'article_body',       -- blog post body (3d)
  'related_articles',   -- blog post related (3d)
  'rich_text',          -- /about, /privacy, /terms (3e)
  'contact_form',       -- /contact (3e)
  'auth_form',          -- /login, /register, /forgot-password (3e)
  'faq',
  'image_text',
  'logo_strip',
  'testimonials'
);

create type menu_location as enum ('header', 'footer', 'mobile');

create type form_type as enum ('contact', 'claim', 'report', 'review_flag');

create type submission_status as enum ('new', 'in_progress', 'resolved', 'spam');

create type audit_action as enum ('create', 'update', 'delete', 'approve', 'reject', 'suspend', 'restore', 'login');

-- §7.5.5 sort options. Kept as an enum so the URL contract is explicit.
create type listing_sort as enum ('nearest', 'newest', 'oldest', 'rating', 'alphabetical');


-- =====================================================================
-- 0002_taxonomy_and_geo.sql
-- =====================================================================

-- 0002 — categories and the location hierarchy
-- §7.5.3 requires countries -> regions -> cities -> areas as relational entities,
-- each indexed, never a bare text address.
--
-- Design note. The reference site models place as ONE flat self-referencing table:
-- /region/north-america, /region/united-states and /region/california all sit at the
-- same URL depth (reference-analysis.md, "URL patterns"). That is genuinely good for
-- linkability. The spec, however, locks a four-level relational model. We honour the
-- spec for storage and reproduce the flat linkability with location_slugs below, so
-- any level resolves from a single route without a path rewrite.

-- ---------------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------------

create table categories (
  id            uuid primary key default gen_random_uuid(),
  parent_id     uuid references categories(id) on delete set null,
  slug          text not null unique,
  name          text not null,
  description   text,
  icon          text,
  sort_order    integer not null default 0,
  is_featured   boolean not null default false,
  seo_title     text,
  seo_description text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint categories_not_own_parent check (id <> parent_id)
);

create index categories_parent_idx   on categories(parent_id);
create index categories_featured_idx on categories(is_featured) where is_featured;
create index categories_sort_idx     on categories(sort_order, name);

-- ---------------------------------------------------------------------------
-- Location hierarchy: countries -> regions -> cities -> areas
-- ---------------------------------------------------------------------------

create table countries (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  name         text not null,
  iso2         char(2) unique,
  iso3         char(3) unique,
  phone_code   text,
  latitude     double precision,
  longitude    double precision,
  hero_image_id uuid,          -- FK added in 0006 once media exists
  intro_copy   text,
  is_featured  boolean not null default false,
  seo_title    text,
  seo_description text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table regions (
  id          uuid primary key default gen_random_uuid(),
  country_id  uuid not null references countries(id) on delete cascade,
  slug        text not null,
  name        text not null,
  code        text,
  latitude    double precision,
  longitude   double precision,
  hero_image_id uuid,
  intro_copy  text,
  is_featured boolean not null default false,
  seo_title   text,
  seo_description text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (country_id, slug)
);

create table cities (
  id         uuid primary key default gen_random_uuid(),
  region_id  uuid not null references regions(id) on delete cascade,
  slug       text not null,
  name       text not null,
  latitude   double precision,
  longitude  double precision,
  hero_image_id uuid,
  intro_copy text,
  is_featured boolean not null default false,
  seo_title  text,
  seo_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (region_id, slug)
);

create table areas (
  id         uuid primary key default gen_random_uuid(),
  city_id    uuid not null references cities(id) on delete cascade,
  slug       text not null,
  name       text not null,
  latitude   double precision,
  longitude  double precision,
  hero_image_id uuid,
  intro_copy text,
  is_featured boolean not null default false,
  seo_title  text,
  seo_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (city_id, slug)
);

-- §7.5.3 "Index all foreign keys"
create index regions_country_idx on regions(country_id);
create index cities_region_idx   on cities(region_id);
create index areas_city_idx      on areas(city_id);

create index countries_featured_idx on countries(is_featured) where is_featured;
create index cities_featured_idx    on cities(is_featured)    where is_featured;

-- ---------------------------------------------------------------------------
-- Flat slug resolution across all four levels
-- ---------------------------------------------------------------------------
-- Lets /location/[slug] resolve a country, region, city or area from one route,
-- reproducing the reference site's flat linkability on top of the spec's hierarchy.

create view location_slugs as
  select 'country'::text as level, id, slug, name, null::uuid as parent_id,
         latitude, longitude
    from countries
  union all
  select 'region', id, slug, name, country_id, latitude, longitude from regions
  union all
  select 'city',   id, slug, name, region_id,  latitude, longitude from cities
  union all
  select 'area',   id, slug, name, city_id,    latitude, longitude from areas;

-- Slugs must be unique across levels for the flat route to be unambiguous.
-- Enforced by trigger in 0007 rather than a constraint, since it spans four tables.


-- =====================================================================
-- 0003_profiles_and_listings.sql
-- =====================================================================

-- 0003 — user profiles and the listings core
-- §7.5.1 business profile fields, §7.5.2 ownership/audit fields.

-- ---------------------------------------------------------------------------
-- Profiles (public mirror of auth.users)
-- ---------------------------------------------------------------------------
-- Supabase Auth owns auth.users. Role and public-facing profile data live here so
-- RLS policies can join against them without touching the auth schema.

create table profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  role          user_role not null default 'user',
  display_name  text,
  avatar_url    text,
  is_suspended  boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index profiles_role_idx on profiles(role);

-- ---------------------------------------------------------------------------
-- Listings
-- ---------------------------------------------------------------------------
-- Nullability is driven by the 13 variations recorded in reference-analysis.md
-- ("Variations observed across examples"). Only name, slug and status are required;
-- every other field was observed absent on at least one real record, or is optional
-- by the spec. Criterion 32 requires the seed to exercise these sparse cases.

create table listings (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique,

  -- §7.5.1 identity
  name            text not null,
  tagline         text,                   -- variation 4: absent on some records
  description     text,

  -- §7.5.1 taxonomy
  category_id     uuid references categories(id) on delete set null,
  subcategory_id  uuid references categories(id) on delete set null,

  -- §7.5.1 contact
  phone_primary   text,                   -- §7.5.1 click-to-call, prominent on mobile
  phone_secondary text,
  email           text,                   -- variation 5: absent on some records
  website         text,

  -- §7.5.1 location: relational hierarchy + free-text address + coordinates
  address         text,
  postal_code     text,
  country_id      uuid references countries(id) on delete set null,
  region_id       uuid references regions(id)   on delete set null,
  city_id         uuid references cities(id)    on delete set null,
  area_id         uuid references areas(id)     on delete set null,
  latitude        double precision,
  longitude       double precision,
  -- Generated geography column: the spatial index and every radius query use this.
  -- Kept in sync automatically so it can never drift from latitude/longitude.
  geo             geography(Point, 4326)
                  generated always as (
                    case
                      when latitude is not null and longitude is not null
                      then st_setsrid(st_makepoint(longitude, latitude), 4326)::geography
                    end
                  ) stored,

  -- §7.5.2 ownership and audit — INTERNAL ONLY.
  -- Criterion 50: none of these may appear in any public payload. Enforced by the
  -- public_listings view in 0007 and the RLS policies in 0008.
  owner_user_id   uuid references profiles(id) on delete set null,
  created_by      uuid references profiles(id) on delete set null,
  last_updated_by uuid references profiles(id) on delete set null,
  status          listing_status not null default 'draft',
  verification    verification_status not null default 'unverified',
  rejection_note  text,

  -- Presentation
  is_featured     boolean not null default false,
  social_links    jsonb not null default '[]'::jsonb,  -- variation: 7 on one record, 0 on others

  -- Denormalised rating aggregates, recalculated by trigger in 0007.
  -- The reference emits no aggregateRating at all; §7.5.8 requires we emit it only
  -- where it is real, so review_count = 0 must mean no rating is rendered.
  rating_average  numeric(2,1),
  review_count    integer not null default 0,

  seo_title       text,
  seo_description text,

  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint listings_lat_range  check (latitude  is null or (latitude  between -90  and 90)),
  constraint listings_lng_range  check (longitude is null or (longitude between -180 and 180)),
  -- Coordinates are meaningful only as a pair; a half-set pair would silently break
  -- distance display (§7.5.5 forbids fabricated distances).
  constraint listings_coords_paired check (
    (latitude is null and longitude is null) or
    (latitude is not null and longitude is not null)
  ),
  constraint listings_rating_range check (
    rating_average is null or (rating_average between 1.0 and 5.0)
  ),
  -- A rating may exist only when reviews do, and vice versa.
  constraint listings_rating_consistent check (
    (review_count = 0 and rating_average is null) or
    (review_count > 0 and rating_average is not null)
  )
);

-- Spatial index — §7.5.3 "add a spatial index on coordinates", §7.5.4 radius queries.
create index listings_geo_idx on listings using gist (geo);

-- Location and taxonomy foreign keys, all indexed per §7.5.3.
create index listings_country_idx  on listings(country_id);
create index listings_region_idx   on listings(region_id);
create index listings_city_idx     on listings(city_id);
create index listings_area_idx     on listings(area_id);
create index listings_category_idx on listings(category_id);
create index listings_subcat_idx   on listings(subcategory_id);
create index listings_owner_idx    on listings(owner_user_id);

-- Public browse path: approved listings ordered by recency. Partial index keeps it
-- small, since drafts and rejects are never listed publicly.
create index listings_public_recent_idx
  on listings(published_at desc nulls last)
  where status = 'approved';

create index listings_featured_idx
  on listings(is_featured) where is_featured and status = 'approved';

create index listings_rating_idx
  on listings(rating_average desc nulls last) where status = 'approved';

create index listings_name_idx on listings(lower(name));

-- §7.5.6 keyword search. Trigram index supports partial matches, which the
-- reference site's search does not do well.
create index listings_search_trgm_idx
  on listings using gin ((coalesce(name,'') || ' ' || coalesce(tagline,'') || ' ' || coalesce(description,'')) gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- Listing images — cover, logo and gallery are distinct roles (3a)
-- ---------------------------------------------------------------------------

create table listing_images (
  id         uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings(id) on delete cascade,
  media_id   uuid,                      -- FK added in 0006 once media exists
  kind       media_kind not null default 'gallery',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index listing_images_listing_idx on listing_images(listing_id, kind, sort_order);
-- At most one cover and one logo per listing; gallery is unbounded.
create unique index listing_images_single_cover_idx
  on listing_images(listing_id) where kind = 'cover';
create unique index listing_images_single_logo_idx
  on listing_images(listing_id) where kind = 'logo';

-- ---------------------------------------------------------------------------
-- Opening hours
-- ---------------------------------------------------------------------------
-- Modelled as rows rather than jsonb so OpeningHoursSpecification (§7.5.8) can be
-- emitted directly. The reference showed four shapes (3a, variations 6-8):
-- normal ranges, "Closed" days, all-day 00:00-23:59 defaults, and the whole section
-- absent. is_closed and is_24h make those explicit instead of encoding them as
-- magic times, so "always open" is distinguishable from an unset default.

create table opening_hours (
  id          uuid primary key default gen_random_uuid(),
  listing_id  uuid not null references listings(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),  -- 0 = Sunday
  opens_at    time,
  closes_at   time,
  is_closed   boolean not null default false,
  is_24h      boolean not null default false,
  sort_order  smallint generated always as (day_of_week) stored,
  unique (listing_id, day_of_week),
  constraint opening_hours_shape check (
    (is_closed and opens_at is null and closes_at is null and not is_24h) or
    (is_24h    and opens_at is null and closes_at is null and not is_closed) or
    (not is_closed and not is_24h and opens_at is not null and closes_at is not null)
  )
);

create index opening_hours_listing_idx on opening_hours(listing_id, day_of_week);

-- ---------------------------------------------------------------------------
-- Amenities / attributes
-- ---------------------------------------------------------------------------

create table amenities (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique,
  name       text not null,
  icon       text,
  sort_order integer not null default 0
);

create table listing_amenities (
  listing_id uuid not null references listings(id)  on delete cascade,
  amenity_id uuid not null references amenities(id) on delete cascade,
  primary key (listing_id, amenity_id)
);

create index listing_amenities_amenity_idx on listing_amenities(amenity_id);


-- =====================================================================
-- 0004_reviews_and_engagement.sql
-- =====================================================================

-- 0004 — reviews, favourites, claims
-- The reference site has NO observable review experience: eight listings were sampled
-- and all showed the zero state, no aggregateRating is ever emitted, and the token set
-- contains no star colour (reference-analysis.md, Prompt 5 §6). Criterion 16 still
-- requires reviews, so this is designed rather than copied.

create table reviews (
  id           uuid primary key default gen_random_uuid(),
  listing_id   uuid not null references listings(id) on delete cascade,
  author_id    uuid references profiles(id) on delete set null,
  rating       smallint not null check (rating between 1 and 5),
  title        text,
  body         text,
  status       review_status not null default 'pending',
  -- Owner or admin reply, per §9.5.4 "reply as owner or admin"
  reply_body   text,
  reply_by     uuid references profiles(id) on delete set null,
  replied_at   timestamptz,
  moderated_by uuid references profiles(id) on delete set null,
  moderated_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- One review per person per business.
  unique (listing_id, author_id)
);

create index reviews_listing_idx  on reviews(listing_id, status, created_at desc);
create index reviews_author_idx   on reviews(author_id);
create index reviews_moderation_idx on reviews(status, created_at desc) where status in ('pending','flagged');

create table favourites (
  user_id    uuid not null references profiles(id) on delete cascade,
  listing_id uuid not null references listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

create index favourites_listing_idx on favourites(listing_id);

-- §7 "claims" — a business owner asserting ownership of an existing listing.
create table claims (
  id           uuid primary key default gen_random_uuid(),
  listing_id   uuid not null references listings(id) on delete cascade,
  claimant_id  uuid not null references profiles(id) on delete cascade,
  message      text,
  evidence_url text,
  status       submission_status not null default 'new',
  handled_by   uuid references profiles(id) on delete set null,
  handled_at   timestamptz,
  created_at   timestamptz not null default now(),
  unique (listing_id, claimant_id)
);

create index claims_status_idx  on claims(status, created_at desc);
create index claims_listing_idx on claims(listing_id);


-- =====================================================================
-- 0005_blog.sql
-- =====================================================================

-- 0005 — blog
-- Structure from reference-analysis.md Prompt 3d. The reference has /blog,
-- /blog/[slug], /blog/category/[slug] and /blog/tag/[slug], with a sidebar of
-- categories and tags, a featured filter, and a related-articles module.

create table blog_categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  name        text not null,
  description text,
  sort_order  integer not null default 0,
  seo_title   text,
  seo_description text,
  created_at  timestamptz not null default now()
);

create table blog_tags (
  id   uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null
);

create table blog_posts (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  title         text not null,
  standfirst    text,                    -- the deck under the H1 (3d)
  body          text,                    -- markdown
  category_id   uuid references blog_categories(id) on delete set null,
  author_id     uuid references profiles(id) on delete set null,
  cover_image_id uuid,                   -- FK added in 0006
  read_minutes  smallint,
  is_featured   boolean not null default false,
  is_published  boolean not null default false,
  published_at  timestamptz,
  -- The reference site has a real canonical defect here: one post's canonical points
  -- at a URL that renders empty (reference-analysis.md finding 6). Storing it
  -- explicitly and defaulting to null means we emit a self-canonical unless overridden.
  canonical_url text,
  seo_title     text,
  seo_description text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint blog_published_has_date check (
    (not is_published) or published_at is not null
  )
);

create table blog_post_tags (
  post_id uuid not null references blog_posts(id) on delete cascade,
  tag_id  uuid not null references blog_tags(id)  on delete cascade,
  primary key (post_id, tag_id)
);

create index blog_posts_published_idx on blog_posts(published_at desc) where is_published;
create index blog_posts_category_idx  on blog_posts(category_id);
create index blog_posts_featured_idx  on blog_posts(is_featured) where is_featured and is_published;
create index blog_post_tags_tag_idx   on blog_post_tags(tag_id);


-- =====================================================================
-- 0006_cms_and_settings.sql
-- =====================================================================

-- 0006 — CMS content model, settings, navigation, media, SEO, audit
-- Verbatim from PROMPT.md §9.5.2, which is what makes §9.5.1 possible: no
-- user-visible string may be hardcoded in a component. Every heading, label, image
-- and CTA on the public site is a row in here.

-- ---------------------------------------------------------------------------
-- Media library (§9.5.4)
-- ---------------------------------------------------------------------------

create table media (
  id          uuid primary key default gen_random_uuid(),
  path        text not null unique,       -- Supabase Storage object path
  alt         text,
  width       integer,
  height      integer,
  size_bytes  bigint,
  mime_type   text,
  folder      text,
  uploaded_by uuid references profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create index media_folder_idx on media(folder, created_at desc);

-- Deferred foreign keys — media is defined after the tables that reference it.
alter table countries      add constraint countries_hero_fk  foreign key (hero_image_id)  references media(id) on delete set null;
alter table regions        add constraint regions_hero_fk    foreign key (hero_image_id)  references media(id) on delete set null;
alter table cities         add constraint cities_hero_fk     foreign key (hero_image_id)  references media(id) on delete set null;
alter table areas          add constraint areas_hero_fk      foreign key (hero_image_id)  references media(id) on delete set null;
alter table listing_images add constraint listing_images_media_fk foreign key (media_id)  references media(id) on delete cascade;
alter table blog_posts     add constraint blog_posts_cover_fk foreign key (cover_image_id) references media(id) on delete set null;

-- ---------------------------------------------------------------------------
-- Pages and sections — the page builder (§9.5.2, §9.5.3)
-- ---------------------------------------------------------------------------

create table pages (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  route_pattern text not null,          -- e.g. '/', '/listing/[slug]'
  page_type     text not null,          -- matches a template name in page-templates.md
  title         text not null,
  is_published  boolean not null default true,
  -- is_system marks routes that must never be deleted from admin (home, 404, auth).
  -- Disabling them would break the site; §9.5.3 allows editing them, not removing them.
  is_system     boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table page_sections (
  id                 uuid primary key default gen_random_uuid(),
  page_id            uuid not null references pages(id) on delete cascade,
  section_key        text not null,
  section_type       section_type not null,
  sort_order         integer not null default 0,
  is_enabled         boolean not null default true,
  heading            text,
  subheading         text,
  body               text,
  image_id           uuid references media(id) on delete set null,
  cta_label          text,
  cta_url            text,
  background_variant text,
  item_limit         integer,
  settings           jsonb not null default '{}'::jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (page_id, section_key)
);

create index page_sections_page_idx on page_sections(page_id, sort_order);

-- Manually curated items for a section, when the admin picks rather than
-- letting an automatic rule fill it (§9.5.3 "manual pick or automatic rule").
create table section_items (
  id         uuid primary key default gen_random_uuid(),
  section_id uuid not null references page_sections(id) on delete cascade,
  sort_order integer not null default 0,
  ref_type   text,                       -- 'listing' | 'category' | 'city' | 'blog_post'
  ref_id     uuid,
  title      text,
  body       text,
  image_id   uuid references media(id) on delete set null,
  url        text
);

create index section_items_section_idx on section_items(section_id, sort_order);

-- ---------------------------------------------------------------------------
-- Global settings (§9.5.4)
-- ---------------------------------------------------------------------------
-- Brand name, logo, colours, contact details, social links, feature toggles.
-- D-2 in OPEN-QUESTIONS.md: the brand name lives here, never in JSX, so renaming
-- the whole site is one admin edit.

create table settings (
  key        text primary key,
  value      jsonb not null,
  "group"    text not null default 'general',
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create index settings_group_idx on settings("group");

-- ---------------------------------------------------------------------------
-- Navigation (§9.5.4 menu builder)
-- ---------------------------------------------------------------------------

create table menus (
  id       uuid primary key default gen_random_uuid(),
  location menu_location not null,
  name     text not null,
  unique (location, name)
);

create table menu_items (
  id          uuid primary key default gen_random_uuid(),
  menu_id     uuid not null references menus(id) on delete cascade,
  parent_id   uuid references menu_items(id) on delete cascade,
  label       text not null,
  url         text not null,
  sort_order  integer not null default 0,
  is_external boolean not null default false,
  icon        text,
  is_visible  boolean not null default true,
  -- Footer columns are menu items whose children are the links (3 columns observed).
  column_heading text
);

create index menu_items_menu_idx   on menu_items(menu_id, sort_order);
create index menu_items_parent_idx on menu_items(parent_id);

-- ---------------------------------------------------------------------------
-- SEO manager (§9.5.4)
-- ---------------------------------------------------------------------------

create table seo_meta (
  id               uuid primary key default gen_random_uuid(),
  page_id          uuid references pages(id) on delete cascade,
  route            text,                  -- for routes without a pages row
  title            text,
  description      text,
  og_image_id      uuid references media(id) on delete set null,
  canonical        text,
  robots           text,
  in_sitemap       boolean not null default true,
  schema_overrides jsonb not null default '{}'::jsonb,
  updated_at       timestamptz not null default now(),
  constraint seo_meta_target check (page_id is not null or route is not null)
);

create unique index seo_meta_page_idx  on seo_meta(page_id) where page_id is not null;
create unique index seo_meta_route_idx on seo_meta(route)   where route is not null;

-- ---------------------------------------------------------------------------
-- Redirects and the 404 log (§9.5.4)
-- ---------------------------------------------------------------------------

create table redirects (
  id          uuid primary key default gen_random_uuid(),
  source      text not null unique,
  destination text not null,
  status_code smallint not null default 301 check (status_code in (301, 302, 307, 308)),
  hits        integer not null default 0,
  created_at  timestamptz not null default now()
);

create table not_found_log (
  path       text primary key,
  hits       integer not null default 1,
  last_seen  timestamptz not null default now()
);

create index not_found_hits_idx on not_found_log(hits desc);

-- ---------------------------------------------------------------------------
-- Forms inbox (§9.5.4)
-- ---------------------------------------------------------------------------

create table form_submissions (
  id         uuid primary key default gen_random_uuid(),
  form_type  form_type not null,
  payload    jsonb not null,
  status     submission_status not null default 'new',
  handled_by uuid references profiles(id) on delete set null,
  handled_at timestamptz,
  -- The reference contact form ships a honeypot field (3e). Keeping the flag lets
  -- admin see what was caught instead of silently discarding it.
  is_spam    boolean not null default false,
  created_at timestamptz not null default now()
);

create index form_submissions_inbox_idx on form_submissions(form_type, status, created_at desc);

-- ---------------------------------------------------------------------------
-- Announcements (§9.5.4 site-wide banner)
-- ---------------------------------------------------------------------------

create table announcements (
  id         uuid primary key default gen_random_uuid(),
  body       text not null,
  cta_label  text,
  cta_url    text,
  variant    text not null default 'info',
  starts_at  timestamptz,
  ends_at    timestamptz,
  is_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  constraint announcements_window check (
    starts_at is null or ends_at is null or ends_at > starts_at
  )
);

-- ---------------------------------------------------------------------------
-- Audit log (§9.5.4, criterion 56)
-- ---------------------------------------------------------------------------
-- Every admin write produces a row, with before/after values.

create table audit_logs (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid references profiles(id) on delete set null,
  action      audit_action not null,
  entity_type text not null,
  entity_id   uuid,
  before      jsonb,
  after       jsonb,
  ip_address  inet,
  created_at  timestamptz not null default now()
);

create index audit_logs_entity_idx on audit_logs(entity_type, entity_id, created_at desc);
create index audit_logs_actor_idx  on audit_logs(actor_id, created_at desc);
create index audit_logs_recent_idx on audit_logs(created_at desc);


-- =====================================================================
-- 0007_functions_and_views.sql
-- =====================================================================

-- 0007 — helper functions, triggers, the geo RPC, and the public projection

-- ---------------------------------------------------------------------------
-- Role helper
-- ---------------------------------------------------------------------------
-- Used by every RLS policy in 0008. SECURITY DEFINER so a user can be checked
-- against profiles without needing select rights on the whole table, and pinned
-- search_path so it cannot be hijacked by a user-created schema.

create or replace function has_min_role(required user_role)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from profiles p
     where p.id = auth.uid()
       and not p.is_suspended
       and p.role >= required          -- enum ordinal comparison; see 0001 ordering
  );
$$;

create or replace function current_role_is_staff()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$ select has_min_role('moderator'); $$;

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------

create or replace function touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','categories','countries','regions','cities','areas',
    'listings','reviews','blog_posts','pages','page_sections'
  ] loop
    execute format(
      'create trigger %I_touch before update on %I
         for each row execute function touch_updated_at()', t || '_updated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Rating aggregation
-- ---------------------------------------------------------------------------
-- §7.5.8: structured data may only claim a rating where one really exists, so the
-- aggregate must be null (not 0) when there are no approved reviews. The check
-- constraint in 0003 enforces that pairing; this keeps it true.

create or replace function recalc_listing_rating()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target uuid := coalesce(new.listing_id, old.listing_id);
  cnt    integer;
  avg_r  numeric(2,1);
begin
  select count(*), round(avg(rating)::numeric, 1)
    into cnt, avg_r
    from reviews
   where listing_id = target and status = 'approved';

  update listings
     set review_count   = cnt,
         rating_average = case when cnt > 0 then avg_r end
   where id = target;

  return null;
end;
$$;

create trigger reviews_recalc_rating
  after insert or update of rating, status or delete on reviews
  for each row execute function recalc_listing_rating();

-- ---------------------------------------------------------------------------
-- Location slug uniqueness across all four levels
-- ---------------------------------------------------------------------------
-- The flat /location/[slug] route (see 0002) is only unambiguous if no slug repeats
-- across countries, regions, cities and areas. Spans four tables, so a constraint
-- cannot express it.

create or replace function assert_location_slug_unique()
returns trigger
language plpgsql
as $$
declare clash text;
begin
  select level into clash
    from location_slugs
   where slug = new.slug
     and id <> new.id
   limit 1;

  if clash is not null then
    raise exception 'location slug "%" already used by a %', new.slug, clash
      using errcode = 'unique_violation';
  end if;
  return new;
end;
$$;

create trigger countries_slug_unique before insert or update of slug on countries
  for each row execute function assert_location_slug_unique();
create trigger regions_slug_unique   before insert or update of slug on regions
  for each row execute function assert_location_slug_unique();
create trigger cities_slug_unique    before insert or update of slug on cities
  for each row execute function assert_location_slug_unique();
create trigger areas_slug_unique     before insert or update of slug on areas
  for each row execute function assert_location_slug_unique();

-- ---------------------------------------------------------------------------
-- Public projection — criterion 50
-- ---------------------------------------------------------------------------
-- §7.5.2: owner_user_id, created_by, last_updated_by, rejection_note and the raw
-- status columns are INTERNAL. Public queries select from here, never from listings,
-- so an internal field cannot leak by someone writing `select *`.
-- security_invoker so the caller's RLS still applies on the underlying table.

create view public_listings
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
    l.published_at, l.created_at, l.updated_at
  from listings l
  where l.status = 'approved';

-- ---------------------------------------------------------------------------
-- Radius search — §7.5.4, server-side only
-- ---------------------------------------------------------------------------
-- "Never load all businesses into the browser and compute distance client-side."
-- st_dwithin on the geography column uses listings_geo_idx.
--
-- §7.5.5: distance is returned only where BOTH sides have real coordinates; a
-- listing with no coordinates returns null distance and the UI must then render no
-- distance at all rather than a guess.
--
-- §7.5.6: keyword + category + location combine in one call, with pagination.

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
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with origin as (
    select case
             when p_lat is not null and p_lng is not null
             then st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography
           end as g
  ),
  filtered as (
    select l.*,
           case
             when o.g is not null and l.geo is not null
             then st_distance(l.geo, o.g) / 1000.0
           end as distance_km
      from listings l
      cross join origin o
     where l.status = 'approved'
       and (p_category_id is null
            or l.category_id = p_category_id
            or l.subcategory_id = p_category_id)
       and (p_country_id is null or l.country_id = p_country_id)
       and (p_region_id  is null or l.region_id  = p_region_id)
       and (p_city_id    is null or l.city_id    = p_city_id)
       and (p_area_id    is null or l.area_id    = p_area_id)
       and (p_min_rating is null or l.rating_average >= p_min_rating)
       and (
             p_query is null
             or l.name        ilike '%' || p_query || '%'
             or l.tagline     ilike '%' || p_query || '%'
             or l.description ilike '%' || p_query || '%'
           )
       -- Radius filter. st_dwithin is index-assisted; a listing with no geo is
       -- excluded when a radius is requested, because an unknown distance cannot
       -- be asserted to be inside it.
       and (
             p_radius_km is null
             or o.g is null
             or (l.geo is not null and st_dwithin(l.geo, o.g, p_radius_km * 1000.0))
           )
  )
  select f.id, f.slug, f.name, f.tagline, f.category_id, f.city_id,
         f.latitude, f.longitude, f.rating_average, f.review_count,
         f.is_featured, f.published_at, f.distance_km,
         count(*) over () as total_count
    from filtered f
   order by
     case when p_sort = 'nearest'      then f.distance_km end asc nulls last,
     case when p_sort = 'rating'       then f.rating_average end desc nulls last,
     case when p_sort = 'alphabetical' then lower(f.name) end asc,
     case when p_sort = 'oldest'       then f.published_at end asc,
     case when p_sort = 'newest'       then f.published_at end desc,
     f.id
   limit greatest(p_limit, 0)
  offset greatest(p_offset, 0);
$$;

-- ---------------------------------------------------------------------------
-- Location page density threshold — §7.5.7, criterion 47
-- ---------------------------------------------------------------------------
-- "Do not mass-generate thin pages." A category+location combination is indexable
-- only above a threshold; below it the page returns noindex or routes to the parent.
-- The threshold lives in settings so it is tunable from admin without a deploy.

create or replace function location_listing_count(
  p_city_id     uuid default null,
  p_area_id     uuid default null,
  p_category_id uuid default null
)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select count(*)::integer
    from listings l
   where l.status = 'approved'
     and (p_city_id     is null or l.city_id = p_city_id)
     and (p_area_id     is null or l.area_id = p_area_id)
     and (p_category_id is null or l.category_id = p_category_id
                                or l.subcategory_id = p_category_id);
$$;

create or replace function is_location_page_indexable(
  p_city_id     uuid default null,
  p_area_id     uuid default null,
  p_category_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select location_listing_count(p_city_id, p_area_id, p_category_id)
         >= coalesce(
              (select (value #>> '{}')::integer from settings
                where key = 'seo.location_page_min_listings'),
              5);
$$;


-- =====================================================================
-- 0008_rls_policies.sql
-- =====================================================================

-- 0008 — Row Level Security
-- §9.5.6: every permission enforced at the database layer AND the route layer.
-- Never trust a client-supplied role — every policy resolves the role server-side
-- through has_min_role(), which reads profiles, not a JWT claim the client controls.
--
-- Criterion 55 requires that privilege escalation as business_owner and as an
-- anonymous user both fail. The shape that guarantees it: anon and authenticated get
-- SELECT on published rows only; writes are owner-scoped or staff-only, with no
-- policy anywhere that lets a row's own columns widen the caller's rights.

alter table profiles           enable row level security;
alter table categories         enable row level security;
alter table countries          enable row level security;
alter table regions            enable row level security;
alter table cities             enable row level security;
alter table areas              enable row level security;
alter table listings           enable row level security;
alter table listing_images     enable row level security;
alter table opening_hours      enable row level security;
alter table amenities          enable row level security;
alter table listing_amenities  enable row level security;
alter table reviews            enable row level security;
alter table favourites         enable row level security;
alter table claims             enable row level security;
alter table blog_categories    enable row level security;
alter table blog_tags          enable row level security;
alter table blog_posts         enable row level security;
alter table blog_post_tags     enable row level security;
alter table media              enable row level security;
alter table pages              enable row level security;
alter table page_sections      enable row level security;
alter table section_items      enable row level security;
alter table settings           enable row level security;
alter table menus              enable row level security;
alter table menu_items         enable row level security;
alter table seo_meta           enable row level security;
alter table redirects          enable row level security;
alter table not_found_log      enable row level security;
alter table form_submissions   enable row level security;
alter table announcements      enable row level security;
alter table audit_logs         enable row level security;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
-- A user reads and edits their own profile but CANNOT change their own role —
-- that is the primary escalation path, so role changes are staff-only and enforced
-- by the with-check clause comparing against the existing row.

create policy profiles_self_read on profiles
  for select using (id = auth.uid() or has_min_role('moderator'));

create policy profiles_self_update on profiles
  for update
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and role = (select p.role from profiles p where p.id = auth.uid())
    and is_suspended = (select p.is_suspended from profiles p where p.id = auth.uid())
  );

create policy profiles_admin_all on profiles
  for all using (has_min_role('admin')) with check (has_min_role('admin'));

-- ---------------------------------------------------------------------------
-- Public taxonomy — world-readable, staff-writable
-- ---------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'categories','countries','regions','cities','areas','amenities',
    'blog_categories','blog_tags','menus','menu_items','redirects','announcements'
  ] loop
    execute format(
      'create policy %I on %I for select using (true)', t || '_public_read', t);
    execute format(
      'create policy %I on %I for all using (has_min_role(''editor''))
         with check (has_min_role(''editor''))', t || '_editor_write', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Listings
-- ---------------------------------------------------------------------------
-- Public sees approved only. Owners see and edit their own in any status, but may
-- not self-approve: status and verification are pinned to their current values on
-- owner updates, so an owner cannot publish or verify their own listing.

create policy listings_public_read on listings
  for select using (status = 'approved');

create policy listings_owner_read on listings
  for select using (owner_user_id = auth.uid() or has_min_role('moderator'));

create policy listings_owner_insert on listings
  for insert with check (
    owner_user_id = auth.uid()
    and status = 'pending'
    and verification = 'unverified'
  );

create policy listings_owner_update on listings
  for update
  using (owner_user_id = auth.uid())
  with check (
    owner_user_id = auth.uid()
    and status       = (select l.status       from listings l where l.id = listings.id)
    and verification = (select l.verification from listings l where l.id = listings.id)
    and is_featured  = (select l.is_featured  from listings l where l.id = listings.id)
  );

create policy listings_staff_all on listings
  for all using (has_min_role('moderator')) with check (has_min_role('moderator'));

-- Child tables inherit visibility from the parent listing.
create policy listing_images_read on listing_images
  for select using (exists (
    select 1 from listings l where l.id = listing_id
      and (l.status = 'approved' or l.owner_user_id = auth.uid() or has_min_role('moderator'))));

create policy listing_images_write on listing_images
  for all using (exists (
    select 1 from listings l where l.id = listing_id
      and (l.owner_user_id = auth.uid() or has_min_role('moderator'))))
  with check (exists (
    select 1 from listings l where l.id = listing_id
      and (l.owner_user_id = auth.uid() or has_min_role('moderator'))));

create policy opening_hours_read on opening_hours
  for select using (exists (
    select 1 from listings l where l.id = listing_id
      and (l.status = 'approved' or l.owner_user_id = auth.uid() or has_min_role('moderator'))));

create policy opening_hours_write on opening_hours
  for all using (exists (
    select 1 from listings l where l.id = listing_id
      and (l.owner_user_id = auth.uid() or has_min_role('moderator'))))
  with check (exists (
    select 1 from listings l where l.id = listing_id
      and (l.owner_user_id = auth.uid() or has_min_role('moderator'))));

create policy listing_amenities_read on listing_amenities
  for select using (exists (
    select 1 from listings l where l.id = listing_id and l.status = 'approved'));

create policy listing_amenities_write on listing_amenities
  for all using (exists (
    select 1 from listings l where l.id = listing_id
      and (l.owner_user_id = auth.uid() or has_min_role('moderator'))))
  with check (exists (
    select 1 from listings l where l.id = listing_id
      and (l.owner_user_id = auth.uid() or has_min_role('moderator'))));

-- ---------------------------------------------------------------------------
-- Reviews
-- ---------------------------------------------------------------------------
-- Anyone reads approved reviews. A signed-in user writes their own, always as
-- 'pending' — self-approval is the escalation to block here. Only the listing owner
-- or staff may set a reply.

create policy reviews_public_read on reviews
  for select using (status = 'approved' or author_id = auth.uid() or has_min_role('moderator'));

create policy reviews_author_insert on reviews
  for insert with check (author_id = auth.uid() and status = 'pending');

create policy reviews_author_update on reviews
  for update
  using (author_id = auth.uid())
  with check (
    author_id = auth.uid()
    and status = 'pending'
    and reply_body is null
  );

create policy reviews_author_delete on reviews
  for delete using (author_id = auth.uid());

create policy reviews_staff_all on reviews
  for all using (has_min_role('moderator')) with check (has_min_role('moderator'));

-- ---------------------------------------------------------------------------
-- Favourites and claims — strictly per-user
-- ---------------------------------------------------------------------------

create policy favourites_own on favourites
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy claims_own_read on claims
  for select using (claimant_id = auth.uid() or has_min_role('moderator'));

create policy claims_own_insert on claims
  for insert with check (claimant_id = auth.uid() and status = 'new');

create policy claims_staff_all on claims
  for all using (has_min_role('moderator')) with check (has_min_role('moderator'));

-- ---------------------------------------------------------------------------
-- Blog
-- ---------------------------------------------------------------------------

create policy blog_posts_public_read on blog_posts
  for select using (is_published or has_min_role('editor'));

create policy blog_posts_editor_write on blog_posts
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

create policy blog_post_tags_read on blog_post_tags
  for select using (exists (
    select 1 from blog_posts b where b.id = post_id and (b.is_published or has_min_role('editor'))));

create policy blog_post_tags_write on blog_post_tags
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

-- ---------------------------------------------------------------------------
-- CMS content — public reads only what is published and enabled
-- ---------------------------------------------------------------------------

create policy pages_public_read on pages
  for select using (is_published or has_min_role('editor'));

create policy pages_editor_write on pages
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

create policy page_sections_public_read on page_sections
  for select using (
    (is_enabled and exists (select 1 from pages p where p.id = page_id and p.is_published))
    or has_min_role('editor'));

create policy page_sections_editor_write on page_sections
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

create policy section_items_public_read on section_items
  for select using (exists (
    select 1 from page_sections s where s.id = section_id and (s.is_enabled or has_min_role('editor'))));

create policy section_items_editor_write on section_items
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

create policy media_public_read on media for select using (true);
create policy media_editor_write on media
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

create policy seo_meta_public_read on seo_meta for select using (true);
create policy seo_meta_editor_write on seo_meta
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

-- Settings are world-readable because the public site renders brand name, logo and
-- contact details from them (§9.5.1). Anything secret belongs in env vars, never here.
create policy settings_public_read on settings for select using (true);
create policy settings_admin_write on settings
  for all using (has_min_role('admin')) with check (has_min_role('admin'));

-- ---------------------------------------------------------------------------
-- Submissions, logs and audit
-- ---------------------------------------------------------------------------
-- Anyone may submit a contact form; nobody but staff may read the inbox.

create policy form_submissions_insert on form_submissions
  for insert with check (true);

create policy form_submissions_staff_read on form_submissions
  for select using (has_min_role('moderator'));

create policy form_submissions_staff_write on form_submissions
  for update using (has_min_role('moderator')) with check (has_min_role('moderator'));

create policy not_found_staff on not_found_log
  for all using (has_min_role('admin')) with check (has_min_role('admin'));

-- Audit log is append-only from the application's perspective: staff read it,
-- nobody updates or deletes it. Writes come from SECURITY DEFINER server code.
create policy audit_logs_staff_read on audit_logs
  for select using (has_min_role('admin'));


-- =====================================================================
-- 0009_security_hardening.sql
-- =====================================================================

-- Applied in response to Supabase's security advisor after 0001-0008.

-- Advisor ERROR: location_slugs ran with the creator's rights instead of the
-- caller's, because the view was created without security_invoker.
drop view if exists location_slugs;
create view location_slugs with (security_invoker = true) as
  select 'country'::text as level, id, slug, name, null::uuid as parent_id, latitude, longitude from countries
  union all
  select 'region', id, slug, name, country_id, latitude, longitude from regions
  union all
  select 'city', id, slug, name, region_id, latitude, longitude from cities
  union all
  select 'area', id, slug, name, city_id, latitude, longitude from areas;

-- Advisor WARN: trigger functions had a mutable search_path.
alter function touch_updated_at() set search_path = public, pg_temp;
alter function assert_location_slug_unique() set search_path = public, pg_temp;

-- Advisor WARN: SECURITY DEFINER helpers were callable over the REST API.
--
-- NOTE: these three revokes DO NOT take effect, and are kept only so the intent
-- is visible. PostgreSQL grants EXECUTE on every function to PUBLIC by default,
-- and revoking from `authenticated` does not remove the PUBLIC grant — verified
-- afterwards with has_function_privilege(), which still reports true.
--
-- Revoking from PUBLIC is not the fix either: RLS policy expressions are
-- evaluated as the querying role, so every policy calling has_min_role() would
-- start failing with "permission denied for function".
--
-- The real fix is to move these helpers into a schema PostgREST does not expose
-- and have the policies call them there. Deferred rather than done here because
-- it means recreating ~30 policies. Residual risk is low: each function reports
-- only on auth.uid(), so a caller learns nothing about anyone else, and
-- recalc_listing_rating is a trigger body that errors if invoked directly.
revoke execute on function has_min_role(user_role) from anon, authenticated;
revoke execute on function current_role_is_staff() from anon, authenticated;
revoke execute on function recalc_listing_rating() from anon, authenticated;

-- search_listings, location_listing_count and is_location_page_indexable are
-- the intended public API surface, so their execute grants stay.

-- Advisor ERROR: spatial_ref_sys is PostGIS's own extension-owned table and
-- cannot have RLS added. Remove it from the exposed API instead — it holds only
-- SRID definitions, no application data.
revoke all on table spatial_ref_sys from anon, authenticated;


-- =====================================================================
-- 0010_profile_on_signup.sql
-- =====================================================================

-- Every auth user needs a matching profiles row: the role lives there, and
-- getCurrentUser() treats a missing profile as signed out. Without this trigger
-- a freshly registered user could authenticate but never be recognised.
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, role, display_name)
  values (
    new.id,
    'user',                                  -- never trust signup metadata for role
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

insert into public.profiles (id, role, display_name)
select u.id, 'user', split_part(u.email, '@', 1)
  from auth.users u
  left join public.profiles p on p.id = u.id
 where p.id is null;


-- =====================================================================
-- 0011_audit_log_insert_policy.sql
-- =====================================================================

-- Found by probing RLS as a real signed-in admin before shipping: audit_logs
-- had a SELECT policy but no INSERT policy, so with RLS enabled every insert
-- was denied. The admin actions would have appeared to succeed while silently
-- recording nothing, leaving criterion 56 unmet.
--
-- Staff may append. actor_id is pinned to auth.uid() so an entry cannot be
-- attributed to someone else. There is deliberately still no UPDATE or DELETE
-- policy: an audit trail that can be rewritten is not an audit trail.
create policy audit_logs_staff_insert on audit_logs
  for insert
  with check (has_min_role('moderator') and actor_id = auth.uid());


-- =====================================================================
-- 0012_search_performance.sql
-- =====================================================================

-- 0012 — search_listings performance
--
-- Measured against 100k seeded listings, every call to the 0007 version took
-- ~150–270 ms regardless of filters: each one was a sequential scan. Two causes:
--
-- 1. A single static plan for all filter combinations. Predicates written as
--    "p_x is null or col = p_x" cannot use an index, because the one cached plan
--    must also be correct when p_x is null. So the GiST index never served a
--    radius search and the FK indexes never served category/city pages.
-- 2. The keyword filter ran ilike on name, tagline and description separately,
--    but listings_search_trgm_idx indexes their concatenation. An index is only
--    used when the query repeats its exact expression, so it was never used.
--
-- The fix builds the WHERE clause from only the filters actually supplied and
-- runs it with EXECUTE, so each call is planned for its own filters. Values are
-- always bound as parameters, never concatenated into the SQL text.
--
-- Also:
-- - The total is counted in its own query instead of count(*) over (), so the
--   page query can stop after `limit` rows by walking a sorted index.
-- - "nearest" sorts with the KNN operator (<->), which the GiST index serves.
-- - % and _ in the user's keyword are escaped: they were matching as wildcards.
-- - p_limit is capped at 100 so one request cannot pull the whole table.
--
-- Signature and result columns are unchanged, so no application code changes and
-- the execute grants on the existing function are kept.

-- Category and city pages list approved listings newest first. These let that
-- query read just the first page from the index instead of sorting every match.
create index if not exists listings_category_recent_idx
  on listings(category_id, published_at desc nulls last)
  where status = 'approved';

create index if not exists listings_city_recent_idx
  on listings(city_id, published_at desc nulls last)
  where status = 'approved';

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
    v_where := v_where || ' and (l.category_id = $2 or l.subcategory_id = $2)';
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
    else                     'l.published_at desc nulls last, l.id'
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


-- =====================================================================
-- 0013_base_content.sql
-- =====================================================================

-- 0013 — base site content
--
-- The schema ships with no rows, and the site renders every heading, menu and
-- brand string from the database (§9.5.1). On a fresh project that meant a bare
-- header, an empty footer and a home page with no sections — and admin could not
-- fix it, because Settings and Pages only edit rows that already exist.
--
-- This inserts the structural content the code reads: settings keys, the pages
-- and section keys each route looks up, and the four menus the layout renders.
-- It adds no businesses, categories or cities; those are real content and are
-- entered through admin.
--
-- Safe to re-run: every insert skips rows that already exist, so admin edits are
-- never overwritten.

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------

insert into settings (key, value, "group") values
  ('brand.name',                      to_jsonb('RankYouSite'::text), 'brand'),
  ('brand.tagline',                   to_jsonb('Find trusted local businesses near you.'::text), 'brand'),
  ('brand.domain',                    to_jsonb('rankyousite.com'::text), 'brand'),
  ('contact.email',                   to_jsonb('hello@rankyousite.com'::text), 'contact'),
  ('footer.copyright',                to_jsonb('RankYouSite'::text), 'general'),
  ('seo.default_title',               to_jsonb('RankYouSite — local business directory'::text), 'seo'),
  ('seo.default_description',         to_jsonb('Search local businesses by name, category and city, with real addresses, opening hours and reviews.'::text), 'seo'),
  ('seo.location_page_min_listings',  to_jsonb(3), 'seo')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Pages
-- ---------------------------------------------------------------------------

insert into pages (slug, route_pattern, page_type, title, is_system) values
  ('home',       '/',           'home',          'Home',       true),
  ('listings',   '/listings',   'listing_index', 'Listings',   true),
  ('categories', '/categories', 'taxonomy',      'Categories', true),
  ('blog',       '/blog',       'blog_index',    'Blog',       true),
  ('about',      '/about',      'static',        'About',      false),
  ('contact',    '/contact',    'contact',       'Contact',    false)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Sections — keys match the findSection() calls in src/app
-- ---------------------------------------------------------------------------

insert into page_sections
  (page_id, section_key, section_type, sort_order, heading, subheading, cta_label, cta_url, item_limit)
select p.id, s.section_key, s.section_type::section_type, s.sort_order,
       s.heading, s.subheading, s.cta_label, s.cta_url, s.item_limit
  from (values
    ('home', 'hero', 'hero_search', 10,
       'Find trusted local businesses',
       'Search by name, category or city. Every listing is reviewed before it goes live.',
       null, null, null),
    ('home', 'categories', 'featured_categories', 20,
       'Browse by category', 'Start with what you need.',
       'All categories', '/categories', 8),
    ('home', 'featured', 'featured_listings', 30,
       'Newest listings', 'Recently added and approved.',
       'View all', '/listings', 6),
    ('home', 'cities', 'taxonomy_grid', 40,
       'Popular cities', 'Businesses near you.',
       null, null, 8),
    ('home', 'cta', 'cta_banner', 50,
       'Own a business?', 'Add it for free. We review every listing before it is published.',
       'Add your business', '/dashboard/listings/new', null),
    ('listings',   'header', 'page_header', 10, 'All listings',
       'Every approved business in the directory.', null, null, null),
    ('categories', 'header', 'page_header', 10, 'Categories',
       'Browse businesses by what they do.', null, null, null),
    ('blog',       'header', 'blog_hero',   10, 'Blog',
       'Guides and news for local businesses and the people who use them.', null, null, null),
    ('about',      'header', 'page_header', 10, 'About RankYouSite',
       'A directory of local businesses, checked by people before it is published.', null, null, null),
    ('contact',    'header', 'page_header', 10, 'Contact us',
       'Questions, corrections or a listing request — send us a message.', null, null, null)
  ) as s(page_slug, section_key, section_type, sort_order, heading, subheading, cta_label, cta_url, item_limit)
  join pages p on p.slug = s.page_slug
on conflict (page_id, section_key) do nothing;

-- ---------------------------------------------------------------------------
-- Menus — names match the getMenu() calls in src/app/layout.tsx
-- ---------------------------------------------------------------------------

insert into menus (location, name) values
  ('header', 'Primary'),
  ('mobile', 'Mobile'),
  ('footer', 'Explore'),
  ('footer', 'Company')
on conflict (location, name) do nothing;

-- menu_items has no natural key, so a menu is filled only while it is empty.
-- That keeps re-runs from duplicating links and leaves admin-edited menus alone.
insert into menu_items (menu_id, label, url, sort_order)
select m.id, i.label, i.url, i.sort_order
  from (values
    ('header', 'Primary', 'Listings',   '/listings',   10),
    ('header', 'Primary', 'Categories', '/categories', 20),
    ('header', 'Primary', 'Blog',       '/blog',       30),
    ('header', 'Primary', 'Contact',    '/contact',    40),
    ('mobile', 'Mobile',  'Listings',   '/listings',   10),
    ('mobile', 'Mobile',  'Categories', '/categories', 20),
    ('mobile', 'Mobile',  'Blog',       '/blog',       30),
    ('mobile', 'Mobile',  'About',      '/about',      40),
    ('mobile', 'Mobile',  'Contact',    '/contact',    50),
    ('mobile', 'Mobile',  'Add your business', '/dashboard/listings/new', 60),
    ('footer', 'Explore', 'Listings',   '/listings',   10),
    ('footer', 'Explore', 'Categories', '/categories', 20),
    ('footer', 'Explore', 'Search',     '/search',     30),
    ('footer', 'Company', 'About',      '/about',      10),
    ('footer', 'Company', 'Blog',       '/blog',       20),
    ('footer', 'Company', 'Contact',    '/contact',    30),
    ('footer', 'Company', 'Sign in',    '/login',      40)
  ) as i(location, menu_name, label, url, sort_order)
  join menus m on m.location = i.location::menu_location and m.name = i.menu_name
 where not exists (select 1 from menu_items x where x.menu_id = m.id);


-- =====================================================================
-- 0014_review_author_name.sql
-- =====================================================================

-- 0014 — reviewer display name
--
-- Reviews are public but profiles are not (profiles_self_read), so an anonymous
-- visitor cannot join a review to its author's name. The name shown on a review
-- is copied onto the review when it is written, which also keeps it stable if
-- the author later renames their profile.

alter table reviews add column if not exists author_name text;

alter table reviews drop constraint if exists reviews_author_name_length;
alter table reviews add constraint reviews_author_name_length
  check (author_name is null or char_length(author_name) <= 80);


-- =====================================================================
-- 0015_media_storage.sql
-- =====================================================================

-- 0015: Supabase Storage for the media library and listing photos.
--
-- Two kinds of object live in one public bucket, told apart by path:
--
--   library/<yyyy>/<uuid>.<ext>                 the admin media library (editors)
--   listings/<uploader uid>/<listing id>/<uuid>.<ext>
--                                               a listing's cover, logo and gallery
--
-- The uploader's uid is in the listing path so an owner's write rights can be
-- expressed as a path prefix that RLS can check without a lookup. The listing id
-- is in it too, so the insert policy can confirm the uploader manages that listing.
--
-- Safe to re-run: the bucket insert does nothing if it exists, and every policy
-- is dropped before it is created.

-- ---------------------------------------------------------------------------
-- Bucket
-- ---------------------------------------------------------------------------
-- Public, so pages render images from the CDN URL
-- (/storage/v1/object/public/media/<path>) with no signed-URL round trip. Public
-- only affects reads; writes still go through the policies below.
--
-- The 5 MB limit and mime allowlist are a backstop enforced by Storage itself.
-- The app validates first (and more strictly, by magic bytes), because Server
-- Action bodies on Vercel are capped at 4.5 MB anyway.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  5 * 1024 * 1024,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- A policy helper that PostgREST does not expose
-- ---------------------------------------------------------------------------
-- 0009 notes that SECURITY DEFINER helpers in `public` are callable over the REST
-- API and that the real fix is a schema PostgREST does not serve. This helper is
-- new, so it starts there. It is SECURITY INVOKER: the listings lookup runs as
-- the caller under the caller's own RLS, which already lets an owner see their
-- listing and a moderator see every listing — the same rule as listing_images.
--
-- Returns true when `p_path` is a listing-photo path under the caller's own uid
-- prefix, for a listing the caller owns or moderates.
create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.can_write_listing_photo(p_path text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select
    p_path ~ '^listings/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]+$'
    and split_part(p_path, '/', 2) = auth.uid()::text
    and exists (
      select 1
        from public.listings l
       -- The regex above has already proved segment 3 is a uuid; the CASE keeps
       -- the cast from ever running on anything else, since AND does not
       -- guarantee evaluation order.
       where l.id = case
                      when p_path ~ '^listings/[^/]+/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
                      then split_part(p_path, '/', 3)::uuid
                    end
         and (l.owner_user_id = auth.uid() or public.has_min_role('moderator'))
    );
$$;

revoke execute on function private.can_write_listing_photo(text) from public, anon;
grant execute on function private.can_write_listing_photo(text) to authenticated;

-- ---------------------------------------------------------------------------
-- storage.objects policies
-- ---------------------------------------------------------------------------
-- Why public.has_min_role() works here: policy expressions are stored as parse
-- trees bound to function OIDs when the policy is created, so the caller's
-- search_path at evaluation time does not matter (it is schema-qualified anyway
-- for readability). The function still needs EXECUTE for the querying role, and
-- it has it: 0009's revokes from anon/authenticated never removed PostgreSQL's
-- default PUBLIC grant, as that migration documents. It is SECURITY DEFINER, so
-- its read of profiles is not blocked by the caller's rights. Storage evaluates
-- these policies as the `authenticated` role with the user's JWT, so auth.uid()
-- is the uploader.

drop policy if exists media_public_read on storage.objects;
create policy media_public_read on storage.objects
  for select using (bucket_id = 'media');

-- Editors and above manage the whole bucket, including the library/ folder.
drop policy if exists media_staff_insert on storage.objects;
create policy media_staff_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media' and public.has_min_role('editor'));

drop policy if exists media_staff_update on storage.objects;
create policy media_staff_update on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and public.has_min_role('editor'))
  with check (bucket_id = 'media' and public.has_min_role('editor'));

drop policy if exists media_staff_delete on storage.objects;
create policy media_staff_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'media' and public.has_min_role('editor'));

-- Owners (and moderators, who edit listings but are below editor) may write only
-- under listings/<their uid>/<a listing they manage>/.
drop policy if exists media_listing_photo_insert on storage.objects;
create policy media_listing_photo_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media' and private.can_write_listing_photo(name));

drop policy if exists media_listing_photo_update on storage.objects;
create policy media_listing_photo_update on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and private.can_write_listing_photo(name))
  with check (bucket_id = 'media' and private.can_write_listing_photo(name));

-- Deleting needs no listing check: an uploader may always clean up their own
-- prefix (even after the listing is gone or changes hands), and moderators may
-- remove any listing photo, since they can already remove the listing_images row.
drop policy if exists media_listing_photo_delete on storage.objects;
create policy media_listing_photo_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'media'
    and name like 'listings/%'
    and (split_part(name, '/', 2) = auth.uid()::text or public.has_min_role('moderator'))
  );

-- ---------------------------------------------------------------------------
-- public.media policies for listing photos
-- ---------------------------------------------------------------------------
-- 0008 keeps media editor-write. These add the narrow case where an owner or a
-- moderator records a photo they just uploaded for a listing they manage.

drop policy if exists media_listing_photo_insert on media;
create policy media_listing_photo_insert on media
  for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and folder = 'listings'
    and private.can_write_listing_photo(path)
  );

drop policy if exists media_listing_photo_delete on media;
create policy media_listing_photo_delete on media
  for delete to authenticated
  using (
    folder = 'listings'
    and path like 'listings/%'
    and (uploaded_by = auth.uid() or public.has_min_role('moderator'))
  );


-- =====================================================================
-- 0016_seo_redirects.sql
-- =====================================================================

-- Public redirect lookup for the admin-managed `redirects` table.
--
-- The site resolves a redirect only for a URL that no route matches
-- (src/app/[...path]/page.tsx), using the anon key. Anon can already read
-- `redirects` (0008), but cannot update it, so counting hits needs this
-- function. It is deliberately narrow: it can only add 1 to `hits` on a row
-- that already exists, and returns nothing else. RLS on `redirects` is not
-- loosened.
--
-- The lookup and the counter bump are one statement, so a redirect costs one
-- round trip rather than a select followed by an rpc.
--
-- The 404 log (not_found_log) is intentionally NOT written from here: every
-- write would be driven by arbitrary anonymous URLs, which lets anyone grow
-- the table without bound. It stays admin-only.
--
-- Re-runnable: create or replace, and grants are idempotent.

create or replace function resolve_redirect(p_path text)
returns table (destination text, status_code smallint)
language sql
volatile
security definer
set search_path = public, pg_temp
as $$
  update redirects r
     set hits = r.hits + 1
   where r.source = p_path
  returning r.destination, r.status_code;
$$;

-- Unlike the helpers in 0009, nothing in an RLS policy calls this, so revoking
-- the default PUBLIC grant is safe and actually takes effect.
revoke all on function resolve_redirect(text) from public;
grant execute on function resolve_redirect(text) to anon, authenticated;


-- =====================================================================
-- 0017_seed_pakistan_and_categories.sql
-- =====================================================================

-- 0017 — starter locations (Pakistan) and business categories
--
-- A fresh database has no cities, and the listing form needs a city, so
-- nobody could add a business. This seeds Pakistan's provinces and
-- territories with its larger cities, plus a set of common categories. All of
-- it is ordinary content: admin can rename, feature or delete any row.
--
-- Safe to re-run. Locations use "where not exists" rather than
-- "on conflict": the cross-level slug trigger (0007) raises before an
-- ON CONFLICT arbiter would be consulted, so a re-run would otherwise fail.
-- Coordinates are city centres, good enough for distance and "near me".

insert into countries (slug, name, iso2, iso3, phone_code, latitude, longitude)
select 'pakistan', 'Pakistan', 'PK', 'PAK', '+92', 30.3753, 69.3451
 where not exists (select 1 from countries where slug = 'pakistan');

insert into regions (country_id, slug, name, code, latitude, longitude)
select c.id, r.slug, r.name, r.code, r.lat, r.lng
  from countries c
 cross join (values
   ('punjab',                      'Punjab',                      'PB', 31.1704, 72.7097),
   ('sindh',                       'Sindh',                       'SD', 25.8943, 68.5247),
   ('khyber-pakhtunkhwa',          'Khyber Pakhtunkhwa',          'KP', 34.9526, 72.3311),
   ('balochistan',                 'Balochistan',                 'BA', 28.4907, 65.0958),
   ('islamabad-capital-territory', 'Islamabad Capital Territory', 'IS', 33.7205, 73.0405),
   ('gilgit-baltistan',            'Gilgit-Baltistan',            'GB', 35.8026, 74.9832),
   ('azad-kashmir',                'Azad Jammu and Kashmir',      'JK', 33.9259, 73.7810)
 ) as r(slug, name, code, lat, lng)
 where c.slug = 'pakistan'
   and not exists (select 1 from location_slugs l where l.slug = r.slug);

insert into cities (region_id, slug, name, latitude, longitude, is_featured)
select g.id, x.slug, x.name, x.lat, x.lng, x.featured
  from regions g
  join (values
    -- Punjab
    ('punjab', 'lahore',            'Lahore',            31.5204, 74.3587, true),
    ('punjab', 'faisalabad',        'Faisalabad',        31.4504, 73.1350, true),
    ('punjab', 'rawalpindi',        'Rawalpindi',        33.5651, 73.0169, true),
    ('punjab', 'multan',            'Multan',            30.1575, 71.5249, true),
    ('punjab', 'gujranwala',        'Gujranwala',        32.1877, 74.1945, false),
    ('punjab', 'sialkot',           'Sialkot',           32.4945, 74.5229, false),
    ('punjab', 'bahawalpur',        'Bahawalpur',        29.3544, 71.6911, false),
    ('punjab', 'sargodha',          'Sargodha',          32.0740, 72.6861, false),
    ('punjab', 'sheikhupura',       'Sheikhupura',       31.7167, 73.9850, false),
    ('punjab', 'gujrat',            'Gujrat',            32.5731, 74.1005, false),
    ('punjab', 'sahiwal',           'Sahiwal',           30.6682, 73.1114, false),
    ('punjab', 'rahim-yar-khan',    'Rahim Yar Khan',    28.4202, 70.2952, false),
    -- Sindh
    ('sindh', 'karachi',            'Karachi',           24.8607, 67.0011, true),
    ('sindh', 'hyderabad',          'Hyderabad',         25.3960, 68.3578, false),
    ('sindh', 'sukkur',             'Sukkur',            27.7052, 68.8574, false),
    ('sindh', 'larkana',            'Larkana',           27.5570, 68.2264, false),
    ('sindh', 'nawabshah',          'Nawabshah',         26.2442, 68.4100, false),
    -- Khyber Pakhtunkhwa
    ('khyber-pakhtunkhwa', 'peshawar',         'Peshawar',         34.0151, 71.5249, true),
    ('khyber-pakhtunkhwa', 'mardan',           'Mardan',           34.1989, 72.0231, false),
    ('khyber-pakhtunkhwa', 'abbottabad',       'Abbottabad',       34.1688, 73.2215, false),
    ('khyber-pakhtunkhwa', 'mingora',          'Mingora (Swat)',   34.7717, 72.3600, false),
    ('khyber-pakhtunkhwa', 'dera-ismail-khan', 'Dera Ismail Khan', 31.8314, 70.9019, false),
    -- Balochistan
    ('balochistan', 'quetta',       'Quetta',            30.1798, 66.9750, true),
    ('balochistan', 'gwadar',       'Gwadar',            25.1264, 62.3225, false),
    -- Territories
    ('islamabad-capital-territory', 'islamabad', 'Islamabad', 33.6844, 73.0479, true),
    ('gilgit-baltistan',            'gilgit',    'Gilgit',    35.9208, 74.3080, false),
    ('azad-kashmir',                'muzaffarabad', 'Muzaffarabad', 34.3700, 73.4711, false)
  ) as x(region_slug, slug, name, lat, lng, featured) on g.slug = x.region_slug
 where not exists (select 1 from location_slugs l where l.slug = x.slug);

-- Categories carry no cross-table slug trigger, so ON CONFLICT is enough.
insert into categories (slug, name, description, sort_order, is_featured) values
  ('restaurants',       'Restaurants',          'Restaurants, cafes, bakeries and takeaways.',            10, true),
  ('doctors',           'Doctors & Clinics',    'General physicians, specialists and clinics.',           20, true),
  ('dentists',          'Dentists',             'Dental clinics and orthodontists.',                      30, true),
  ('hospitals',         'Hospitals',            'Hospitals, labs and diagnostic centres.',                40, false),
  ('pharmacies',        'Pharmacies',           'Chemists and medical stores.',                           50, false),
  ('beauty-salons',     'Beauty Salons & Spas', 'Salons, barbers, spas and bridal makeup.',               60, true),
  ('gyms',              'Gyms & Fitness',       'Gyms, fitness studios and trainers.',                    70, false),
  ('schools',           'Schools & Academies',  'Schools, tuition centres and training institutes.',      80, true),
  ('real-estate',       'Real Estate',          'Property dealers, builders and developers.',             90, true),
  ('car-repair',        'Car Repair',           'Mechanics, workshops, tyres and car wash.',             100, false),
  ('car-dealers',       'Car Dealers',          'New and used car showrooms and rentals.',               110, false),
  ('plumbers',          'Plumbers',             'Plumbing, water tanks and sanitary work.',              120, true),
  ('electricians',      'Electricians',         'Electrical repair, wiring, solar and UPS.',             130, true),
  ('ac-repair',         'AC & Appliance Repair','Air conditioner, fridge and appliance servicing.',      140, false),
  ('lawyers',           'Lawyers',              'Law firms, advocates and legal consultants.',           150, false),
  ('accountants',       'Accountants & Tax',    'Accountants, tax consultants and auditors.',            160, false),
  ('hotels',            'Hotels & Guest Houses','Hotels, guest houses and short stays.',                 170, false),
  ('travel-agents',     'Travel Agents',        'Travel, tickets, visas, Hajj and Umrah.',               180, false),
  ('shopping',          'Shopping & Retail',    'Shops, supermarkets, clothing and electronics.',        190, false),
  ('it-services',       'IT & Web Services',    'Software houses, web design, repair and internet.',     200, false),
  ('event-services',    'Events & Wedding',     'Marquees, caterers, photographers and decorators.',     210, false),
  ('home-services',     'Home Services',        'Cleaning, pest control, movers and carpenters.',        220, false)
on conflict (slug) do nothing;


-- =====================================================================
-- 0018_brand_name_and_new_pages.sql
-- =====================================================================

-- 0018 — one brand name, and the pages behind /services, /privacy and /terms
--
-- The brand was spelled three ways across the site ("Rank Your Site" in the home
-- title, "RankYouSite" in page titles, "RankYourSite" on the About page). Search
-- engines read those as different names, so every stored copy is normalised to
-- "RankYouSite", which matches the domain (rankyousite.com) and the code default.
--
-- It also adds the page rows for the new routes, so their headings can be edited
-- in admin (Pages only edits rows that already exist).
--
-- Safe to re-run: the renames only touch text that still has an old spelling,
-- and the inserts skip rows that already exist.

-- ---------------------------------------------------------------------------
-- Brand name
-- ---------------------------------------------------------------------------

update settings
   set value = to_jsonb(regexp_replace(value #>> '{}', 'Rank[ ]?Your[ ]?Site|Rank You Site', 'RankYouSite', 'gi')),
       updated_at = now()
 where jsonb_typeof(value) = 'string'
   and value #>> '{}' ~* 'Rank[ ]?Your[ ]?Site|Rank You Site';

update page_sections
   set heading    = regexp_replace(heading,    'Rank[ ]?Your[ ]?Site|Rank You Site', 'RankYouSite', 'gi'),
       subheading = regexp_replace(subheading, 'Rank[ ]?Your[ ]?Site|Rank You Site', 'RankYouSite', 'gi'),
       body       = regexp_replace(body,       'Rank[ ]?Your[ ]?Site|Rank You Site', 'RankYouSite', 'gi'),
       cta_label  = regexp_replace(cta_label,  'Rank[ ]?Your[ ]?Site|Rank You Site', 'RankYouSite', 'gi'),
       updated_at = now()
 where concat_ws(' ', heading, subheading, body, cta_label) ~* 'Rank[ ]?Your[ ]?Site|Rank You Site';

update seo_meta
   set title       = regexp_replace(title,       'Rank[ ]?Your[ ]?Site|Rank You Site', 'RankYouSite', 'gi'),
       description = regexp_replace(description, 'Rank[ ]?Your[ ]?Site|Rank You Site', 'RankYouSite', 'gi')
 where concat_ws(' ', title, description) ~* 'Rank[ ]?Your[ ]?Site|Rank You Site';

update menu_items
   set label = regexp_replace(label, 'Rank[ ]?Your[ ]?Site|Rank You Site', 'RankYouSite', 'gi')
 where label ~* 'Rank[ ]?Your[ ]?Site|Rank You Site';

-- ---------------------------------------------------------------------------
-- Pages for the new routes
-- ---------------------------------------------------------------------------

insert into pages (slug, route_pattern, page_type, title, is_system) values
  ('services', '/services', 'static', 'SEO services',   false),
  ('privacy',  '/privacy',  'static', 'Privacy policy', false),
  ('terms',    '/terms',    'static', 'Terms of use',   false)
on conflict (slug) do nothing;

insert into page_sections
  (page_id, section_key, section_type, sort_order, heading, subheading)
select p.id, 'header', 'page_header'::section_type, 10,
       'SEO services for local businesses',
       'RankYouSite helps businesses across Pakistan get found on Google — in local search, on Maps and on the directory itself.'
  from pages p
 where p.slug = 'services'
on conflict (page_id, section_key) do nothing;


-- =====================================================================
-- 0018_review_criteria.sql
-- =====================================================================

-- 0018 — per-aspect review ratings
--
-- The listing page asks for an overall rating plus three optional aspects:
-- service, hospitality and pricing. The overall score stays in reviews.rating,
-- which is the only column the rating aggregate trigger reads, so these columns
-- change no existing behaviour. They are nullable: reviews written before this
-- migration, and aspects a reviewer skips, have no value.

alter table reviews add column if not exists rating_service     smallint;
alter table reviews add column if not exists rating_hospitality smallint;
alter table reviews add column if not exists rating_pricing     smallint;

alter table reviews drop constraint if exists reviews_rating_service_range;
alter table reviews add constraint reviews_rating_service_range
  check (rating_service is null or rating_service between 1 and 5);

alter table reviews drop constraint if exists reviews_rating_hospitality_range;
alter table reviews add constraint reviews_rating_hospitality_range
  check (rating_hospitality is null or rating_hospitality between 1 and 5);

alter table reviews drop constraint if exists reviews_rating_pricing_range;
alter table reviews add constraint reviews_rating_pricing_range
  check (rating_pricing is null or rating_pricing between 1 and 5);


-- =====================================================================
-- 0018_seed_uk_us_uae.sql
-- =====================================================================

-- 0018 — starter locations for the launch markets: UK, US and UAE
--
-- The site no longer targets Pakistan. This seeds the United Kingdom (its four
-- nations), the United States (the states of the starter cities) and the
-- United Arab Emirates (all seven emirates), each with its larger cities. It
-- mirrors src/lib/starter-data.ts, which the admin "Load starter data" button
-- inserts. All of it is ordinary content: admin can rename, feature or delete
-- any row.
--
-- Pakistan's rows from 0017 are kept (listings may point at them) but no
-- longer featured. countries has no active/published flag, so un-featuring is
-- the only switch; delete them in Admin -> Locations once nothing uses them.
--
-- Location slugs are unique across countries, regions and cities (0007
-- trigger), so where a region and its main city share a name the region slug
-- carries a suffix: new-york-state / new-york, dubai-emirate / dubai.
--
-- Safe to re-run. Locations use "where not exists" rather than
-- "on conflict", for the same reason as 0017: the cross-level slug trigger
-- raises before an ON CONFLICT arbiter would be consulted.
-- Coordinates are city centres, good enough for distance and "near me".

insert into countries (slug, name, iso2, iso3, phone_code, latitude, longitude)
select c.slug, c.name, c.iso2, c.iso3, c.phone_code, c.lat, c.lng
  from (values
    ('united-kingdom',       'United Kingdom',       'GB', 'GBR', '+44',  55.3781, -3.4360),
    ('united-states',        'United States',        'US', 'USA', '+1',   37.0902, -95.7129),
    ('united-arab-emirates', 'United Arab Emirates', 'AE', 'ARE', '+971', 23.4241, 53.8478)
  ) as c(slug, name, iso2, iso3, phone_code, lat, lng)
 where not exists (select 1 from location_slugs l where l.slug = c.slug)
   and not exists (select 1 from countries x where x.iso2 = c.iso2 or x.iso3 = c.iso3);

insert into regions (country_id, slug, name, code, latitude, longitude)
select c.id, r.slug, r.name, r.code, r.lat, r.lng
  from countries c
  join (values
    -- United Kingdom
    ('united-kingdom',       'england',                'England',              'ENG', 52.3555, -1.1743),
    ('united-kingdom',       'scotland',               'Scotland',             'SCT', 56.4907, -4.2026),
    ('united-kingdom',       'wales',                  'Wales',                'WLS', 52.1307, -3.7837),
    ('united-kingdom',       'northern-ireland',       'Northern Ireland',     'NIR', 54.7877, -6.4923),
    -- United States
    ('united-states',        'new-york-state',         'New York',             'NY',  43.2994, -74.2179),
    ('united-states',        'california',             'California',           'CA',  36.7783, -119.4179),
    ('united-states',        'illinois',               'Illinois',             'IL',  40.6331, -89.3985),
    ('united-states',        'texas',                  'Texas',                'TX',  31.9686, -99.9018),
    ('united-states',        'florida',                'Florida',              'FL',  27.6648, -81.5158),
    ('united-states',        'arizona',                'Arizona',              'AZ',  34.0489, -111.0937),
    ('united-states',        'washington',             'Washington',           'WA',  47.7511, -120.7401),
    ('united-states',        'massachusetts',          'Massachusetts',        'MA',  42.4072, -71.3824),
    ('united-states',        'nevada',                 'Nevada',               'NV',  38.8026, -116.4194),
    ('united-states',        'district-of-columbia',   'District of Columbia', 'DC',  38.9072, -77.0369),
    -- United Arab Emirates
    ('united-arab-emirates', 'abu-dhabi-emirate',      'Abu Dhabi',            'AZ',  23.4677, 53.7369),
    ('united-arab-emirates', 'dubai-emirate',          'Dubai',                'DU',  25.0657, 55.1713),
    ('united-arab-emirates', 'sharjah-emirate',        'Sharjah',              'SH',  25.2867, 55.6206),
    ('united-arab-emirates', 'ajman-emirate',          'Ajman',                'AJ',  25.4052, 55.5136),
    ('united-arab-emirates', 'umm-al-quwain-emirate',  'Umm Al Quwain',        'UQ',  25.5205, 55.7134),
    ('united-arab-emirates', 'ras-al-khaimah-emirate', 'Ras Al Khaimah',       'RK',  25.6741, 55.9804),
    ('united-arab-emirates', 'fujairah-emirate',       'Fujairah',             'FU',  25.4111, 56.2482)
  ) as r(country_slug, slug, name, code, lat, lng) on c.slug = r.country_slug
 where not exists (select 1 from location_slugs l where l.slug = r.slug);

insert into cities (region_id, slug, name, latitude, longitude, is_featured)
select g.id, x.slug, x.name, x.lat, x.lng, x.featured
  from regions g
  join countries c on c.id = g.country_id
  join (values
    -- United Kingdom
    ('united-kingdom',       'england',                'london',               'London',               51.5074,  -0.1278,   true),
    ('united-kingdom',       'england',                'manchester',           'Manchester',           53.4808,  -2.2426,   true),
    ('united-kingdom',       'england',                'birmingham',           'Birmingham',           52.4862,  -1.8904,   true),
    ('united-kingdom',       'england',                'leeds',                'Leeds',                53.8008,  -1.5491,   false),
    ('united-kingdom',       'england',                'liverpool',            'Liverpool',            53.4084,  -2.9916,   false),
    ('united-kingdom',       'england',                'bristol',              'Bristol',              51.4545,  -2.5879,   false),
    ('united-kingdom',       'england',                'sheffield',            'Sheffield',            53.3811,  -1.4701,   false),
    ('united-kingdom',       'england',                'newcastle-upon-tyne',  'Newcastle upon Tyne',  54.9783,  -1.6178,   false),
    ('united-kingdom',       'scotland',               'edinburgh',            'Edinburgh',            55.9533,  -3.1883,   true),
    ('united-kingdom',       'scotland',               'glasgow',              'Glasgow',              55.8642,  -4.2518,   true),
    ('united-kingdom',       'wales',                  'cardiff',              'Cardiff',              51.4816,  -3.1791,   false),
    ('united-kingdom',       'northern-ireland',       'belfast',              'Belfast',              54.5973,  -5.9301,   false),
    -- United States
    ('united-states',        'new-york-state',         'new-york',             'New York',             40.7128,  -74.0060,  true),
    ('united-states',        'california',             'los-angeles',          'Los Angeles',          34.0522,  -118.2437, true),
    ('united-states',        'california',             'san-francisco',        'San Francisco',        37.7749,  -122.4194, false),
    ('united-states',        'illinois',               'chicago',              'Chicago',              41.8781,  -87.6298,  true),
    ('united-states',        'texas',                  'houston',              'Houston',              29.7604,  -95.3698,  true),
    ('united-states',        'texas',                  'dallas',               'Dallas',               32.7767,  -96.7970,  false),
    ('united-states',        'florida',                'miami',                'Miami',                25.7617,  -80.1918,  true),
    ('united-states',        'arizona',                'phoenix',              'Phoenix',              33.4484,  -112.0740, false),
    ('united-states',        'washington',             'seattle',              'Seattle',              47.6062,  -122.3321, false),
    ('united-states',        'massachusetts',          'boston',               'Boston',               42.3601,  -71.0589,  false),
    ('united-states',        'nevada',                 'las-vegas',            'Las Vegas',            36.1699,  -115.1398, false),
    ('united-states',        'district-of-columbia',   'washington-dc',        'Washington, D.C.',     38.9072,  -77.0369,  false),
    -- United Arab Emirates
    ('united-arab-emirates', 'dubai-emirate',          'dubai',                'Dubai',                25.2048,  55.2708,   true),
    ('united-arab-emirates', 'abu-dhabi-emirate',      'abu-dhabi',            'Abu Dhabi',            24.4539,  54.3773,   true),
    ('united-arab-emirates', 'abu-dhabi-emirate',      'al-ain',               'Al Ain',               24.2075,  55.7447,   false),
    ('united-arab-emirates', 'sharjah-emirate',        'sharjah',              'Sharjah',              25.3463,  55.4209,   true),
    ('united-arab-emirates', 'ajman-emirate',          'ajman',                'Ajman',                25.4052,  55.5136,   false),
    ('united-arab-emirates', 'umm-al-quwain-emirate',  'umm-al-quwain',        'Umm Al Quwain',        25.5647,  55.5552,   false),
    ('united-arab-emirates', 'ras-al-khaimah-emirate', 'ras-al-khaimah',       'Ras Al Khaimah',       25.8007,  55.9762,   false),
    ('united-arab-emirates', 'fujairah-emirate',       'fujairah',             'Fujairah',             25.1288,  56.3265,   false)
  ) as x(country_slug, region_slug, slug, name, lat, lng, featured)
    on c.slug = x.country_slug and g.slug = x.region_slug
 where not exists (select 1 from location_slugs l where l.slug = x.slug);

-- Stop promoting Pakistan. Rows stay, so listings that reference them keep working.
update countries set is_featured = false where slug = 'pakistan' and is_featured;
update regions   set is_featured = false
 where is_featured and country_id in (select id from countries where slug = 'pakistan');
update cities    set is_featured = false
 where is_featured and region_id in (
   select r.id from regions r join countries c on c.id = r.country_id where c.slug = 'pakistan');


-- =====================================================================
-- 0019_profile_from_oauth.sql
-- =====================================================================

-- 0019 — profiles for Google (OAuth) sign-ins
--
-- 0010's handle_new_user() only read `display_name`, which our email signup
-- form sets. Google-created users carry `full_name` / `name` and
-- `avatar_url` / `picture` in raw_user_meta_data instead, so they ended up
-- named after their email prefix. Same trigger, same 'user' role (metadata is
-- still never trusted for role) — it just reads the provider's fields too.
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  avatar text := coalesce(meta ->> 'avatar_url', meta ->> 'picture');
begin
  insert into public.profiles (id, role, display_name, avatar_url)
  values (
    new.id,
    'user',                                  -- never trust signup metadata for role
    left(coalesce(
      nullif(btrim(meta ->> 'display_name'), ''),
      nullif(btrim(meta ->> 'full_name'), ''),
      nullif(btrim(meta ->> 'name'), ''),
      split_part(new.email, '@', 1)
    ), 80),
    case when avatar like 'https://%' then avatar end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;


-- =====================================================================
-- 0020_categories_for_uk_us_uae.sql
-- =====================================================================

-- 0020 — category descriptions for the UK, US and UAE
--
-- 0017 wrote category descriptions for the Pakistan market (property dealers,
-- solar and UPS, marquees, Hajj and Umrah). This rewords them for the new
-- markets. Slugs and names are unchanged, and a description is only replaced
-- while it still holds the original 0017 text, so admin edits are kept.

update categories c
   set description = v.new_description
  from (values
  ('schools', 'Schools, tuition centres and training institutes.', 'Schools, tutoring centres and training institutes.'),
  ('pharmacies', 'Chemists and medical stores.', 'Pharmacies, chemists and drugstores.'),
  ('real-estate', 'Property dealers, builders and developers.', 'Estate agents, realtors, builders and developers.'),
  ('plumbers', 'Plumbing, water tanks and sanitary work.', 'Plumbing, heating, boilers and bathroom fitting.'),
  ('electricians', 'Electrical repair, wiring, solar and UPS.', 'Electrical repair, wiring, EV chargers and solar panels.'),
  ('ac-repair', 'Air conditioner, fridge and appliance servicing.', 'Air conditioning, heating and appliance servicing.'),
  ('lawyers', 'Law firms, advocates and legal consultants.', 'Law firms, solicitors, attorneys and legal consultants.'),
  ('accountants', 'Accountants, tax consultants and auditors.', 'Accountants, tax advisers, CPAs and auditors.'),
  ('hotels', 'Hotels, guest houses and short stays.', 'Hotels, B&Bs, serviced apartments and short stays.'),
  ('travel-agents', 'Travel, tickets, visas, Hajj and Umrah.', 'Travel agents, tours, flights and visa services.'),
  ('it-services', 'Software houses, web design, repair and internet.', 'IT support, web design, software development and computer repair.'),
  ('event-services', 'Marquees, caterers, photographers and decorators.', 'Venues, caterers, photographers and event planners.')
  ) as v(slug, old_description, new_description)
 where c.slug = v.slug
   and c.description = v.old_description;


-- =====================================================================
-- 0021_smartbizdir_homepage.sql
-- =====================================================================

-- 0021 — homepage rebuild (SmartBizDir layout): page builder fields, taxonomy, content, newsletter
--
-- The homepage is now rendered section by section from page_sections in
-- sort_order, by section_type (src/lib/home.ts), so editors can reorder,
-- disable, add and fill sections from Admin → Pages & sections. This migration:
--
--   1. adds the per-item fields the section editor needs (subtitle, icon,
--      enabled flag) and a newsletter_subscribers table;
--   2. loads the SmartBizDir category tree (18 parents) and the cities the
--      reference site lists, adopting matching 0017 starter rows;
--   3. makes search_listings match a parent category's children, so choosing
--      "Health & Medical" in the hero search also finds "Doctors";
--   4. seeds the homepage sections, their items, the menus and the settings the
--      header and footer read.
--
-- Safe to re-run, and it never overwrites an admin edit: rows are inserted only
-- when missing, and existing rows are changed only while they still hold the
-- exact default values an earlier migration wrote. Copy may contain the token
-- {brand}, which the site replaces with the brand.name setting when rendering.

-- ===========================================================================
-- 1. Schema
-- ===========================================================================

alter table section_items add column if not exists subtitle   text;
alter table section_items add column if not exists icon       text;
alter table section_items add column if not exists is_enabled boolean not null default true;
alter table section_items add column if not exists created_at timestamptz not null default now();
alter table section_items add column if not exists updated_at timestamptz not null default now();

do $$ begin
  alter table section_items add constraint section_items_ref_type_check
    check (ref_type is null or ref_type in ('listing', 'category', 'city', 'blog_post'));
exception when duplicate_object then null;
end $$;

drop trigger if exists section_items_updated_touch on section_items;
create trigger section_items_updated_touch before update on section_items
  for each row execute function touch_updated_at();

-- What a business card needs beyond search_listings: the phone number and a
-- short excerpt. Cut to 200 characters in the database so a card never pulls a
-- full description across the wire. security_invoker keeps the caller's RLS.
create or replace view public_listing_cards
with (security_invoker = true)
as
  select id,
         phone_primary,
         left(btrim(regexp_replace(coalesce(description, ''), '\s+', ' ', 'g')), 200) as excerpt
    from public_listings;

grant select on public_listing_cards to anon, authenticated;

-- Newsletter sign-ups from the footer form. Its own table rather than
-- form_submissions: an address should be stored once, which needs a unique
-- constraint, and the inbox is for messages that need a reply.
create table if not exists newsletter_subscribers (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique,
  source     text,
  status     text not null default 'active',
  created_at timestamptz not null default now(),
  constraint newsletter_email_format check (
    email = lower(email) and length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  constraint newsletter_status_check check (status in ('active', 'unsubscribed'))
);

create index if not exists newsletter_subscribers_recent_idx
  on newsletter_subscribers(created_at desc);

alter table newsletter_subscribers enable row level security;

-- Visitors never write the table directly: a plain insert answers 201 for a
-- new address and 409 for a known one, so anyone holding the public key could
-- test whether an address is on the list. They subscribe through
-- subscribe_newsletter() below, which answers identically either way.
drop policy if exists newsletter_public_insert on newsletter_subscribers;

drop policy if exists newsletter_staff_read on newsletter_subscribers;
create policy newsletter_staff_read on newsletter_subscribers
  for select using (has_min_role('moderator'));

drop policy if exists newsletter_staff_update on newsletter_subscribers;
create policy newsletter_staff_update on newsletter_subscribers
  for update using (has_min_role('moderator')) with check (has_min_role('moderator'));

drop policy if exists newsletter_admin_delete on newsletter_subscribers;
create policy newsletter_admin_delete on newsletter_subscribers
  for delete using (has_min_role('admin'));

create or replace function subscribe_newsletter(p_email text, p_source text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'invalid email address' using errcode = '22023';
  end if;
  -- An address already on the list, subscribed or not, is left as it is:
  -- typing it in again must not undo somebody's unsubscribe.
  insert into newsletter_subscribers (email, source)
  values (v_email, left(nullif(btrim(p_source), ''), 40))
  on conflict (email) do nothing;
end;
$$;

revoke execute on function subscribe_newsletter(text, text) from public;
grant execute on function subscribe_newsletter(text, text) to anon, authenticated;

-- ===========================================================================
-- 2. Taxonomy — SmartBizDir's 18 parent categories and their children
-- ===========================================================================
-- Parent slugs match the reference site's category URLs. Its duplicated
-- children are merged: Catering lives under Food & Restaurant, Rent a Car under
-- Automotive, and Electricians/Plumbers under Home Services.

insert into categories (slug, name, sort_order)
values
  ('agriculture-farming',      'Agriculture & Farming',      10),
  ('automotive',               'Automotive',                 20),
  ('beauty-spa',               'Beauty & Spa',               30),
  ('construction-real-estate', 'Construction & Real Estate', 40),
  ('education-training',       'Education & Training',       50),
  ('events-entertainment',     'Events & Entertainment',     60),
  ('finance-banking',          'Finance & Banking',          70),
  ('food-restaurant',          'Food & Restaurant',          80),
  ('health-medical',           'Health & Medical',           90),
  ('home-services',            'Home Services',             100),
  ('hotels-travel',            'Hotels & Travel',           110),
  ('it-technology',            'IT & Technology',           120),
  ('law-legal-services',       'Law & Legal Services',      130),
  ('manufacturing-industry',   'Manufacturing & Industry',  140),
  ('media-advertising',        'Media & Advertising',       150),
  ('professional-services',    'Professional Services',     160),
  ('retail-shopping',          'Retail & Shopping',         170),
  ('sports-fitness',           'Sports & Fitness',          180)
on conflict (slug) do nothing;

-- A child whose slug already exists as a top-level 0017 starter row, still under
-- its starter name, is adopted into the tree (and renamed to the tree's name)
-- rather than duplicated. Anything an editor has renamed or re-parented is left
-- exactly as it is.
insert into categories (parent_id, slug, name, sort_order)
select p.id, c.slug, c.name, c.sort_order
  from (values
    ('agriculture-farming', 'agricultural-machinery', 'Agricultural Machinery', 10),
    ('agriculture-farming', 'dairy-farms',            'Dairy Farms',            20),
    ('agriculture-farming', 'fertilizers',            'Fertilizers',            30),
    ('agriculture-farming', 'fish-farms',             'Fish Farms',             40),
    ('agriculture-farming', 'livestock',              'Livestock',              50),
    ('agriculture-farming', 'poultry-farms',          'Poultry Farms',          60),
    ('agriculture-farming', 'seeds',                  'Seeds',                  70),
    ('automotive', 'auto-electricians', 'Auto Electricians', 10),
    ('automotive', 'auto-workshops',    'Auto Workshops',    20),
    ('automotive', 'bike-dealers',      'Bike Dealers',      30),
    ('automotive', 'car-dealers',       'Car Dealers',       40),
    ('automotive', 'car-wash',          'Car Wash',          50),
    ('automotive', 'oil-change',        'Oil Change',        60),
    ('automotive', 'rent-a-car',        'Rent a Car',        70),
    ('automotive', 'spare-parts',       'Spare Parts',       80),
    ('automotive', 'tyre-shops',        'Tyre Shops',        90),
    ('beauty-spa', 'barbers',       'Barbers',       10),
    ('beauty-spa', 'beauty-salons', 'Beauty Salons', 20),
    ('beauty-spa', 'bridal-makeup', 'Bridal Makeup', 30),
    ('beauty-spa', 'hair-salons',   'Hair Salons',   40),
    ('beauty-spa', 'makeup-artists','Makeup Artists',50),
    ('beauty-spa', 'nail-salons',   'Nail Salons',   60),
    ('beauty-spa', 'skin-clinics',  'Skin Clinics',  70),
    ('beauty-spa', 'spa',           'Spa',           80),
    ('construction-real-estate', 'architects',            'Architects',            10),
    ('construction-real-estate', 'builders',              'Builders',              20),
    ('construction-real-estate', 'construction-material', 'Construction Material', 30),
    ('construction-real-estate', 'contractors',           'Contractors',           40),
    ('construction-real-estate', 'interior-designers',    'Interior Designers',    50),
    ('construction-real-estate', 'paint-services',        'Paint Services',        60),
    ('construction-real-estate', 'real-estate-agents',    'Real Estate Agents',    70),
    ('education-training', 'coaching-centers',    'Coaching Centers',    10),
    ('education-training', 'colleges',            'Colleges',            20),
    ('education-training', 'it-training',         'IT Training',         30),
    ('education-training', 'language-institutes', 'Language Institutes', 40),
    ('education-training', 'online-courses',      'Online Courses',      50),
    ('education-training', 'quran-academies',     'Quran Academies',     60),
    ('education-training', 'schools',             'Schools',             70),
    ('education-training', 'tuition-centers',     'Tuition Centers',     80),
    ('education-training', 'universities',        'Universities',        90),
    ('events-entertainment', 'decorators',            'Decorators',            10),
    ('events-entertainment', 'djs',                   'DJs',                   20),
    ('events-entertainment', 'event-planners',        'Event Planners',        30),
    ('events-entertainment', 'marquee-banquet-halls', 'Marquee/Banquet Halls', 40),
    ('events-entertainment', 'photographers',         'Photographers',         50),
    ('events-entertainment', 'videographers',         'Videographers',         60),
    ('events-entertainment', 'wedding-planners',      'Wedding Planners',      70),
    ('finance-banking', 'accountants',        'Accountants',        10),
    ('finance-banking', 'banks',              'Banks',              20),
    ('finance-banking', 'insurance',          'Insurance',          30),
    ('finance-banking', 'investment-advisors','Investment Advisors',40),
    ('finance-banking', 'loan-services',      'Loan Services',      50),
    ('finance-banking', 'microfinance',       'Microfinance',       60),
    ('finance-banking', 'money-transfer',     'Money Transfer',     70),
    ('finance-banking', 'tax-consultants',    'Tax Consultants',    80),
    ('food-restaurant', 'bakeries',        'Bakeries',        10),
    ('food-restaurant', 'bbq',             'BBQ',             20),
    ('food-restaurant', 'cafes',           'Cafes',           30),
    ('food-restaurant', 'catering',        'Catering',        40),
    ('food-restaurant', 'fast-food',       'Fast Food',       50),
    ('food-restaurant', 'home-chefs',      'Home Chefs',      60),
    ('food-restaurant', 'ice-cream-shops', 'Ice Cream Shops', 70),
    ('food-restaurant', 'pizza',           'Pizza',           80),
    ('food-restaurant', 'restaurants',     'Restaurants',     90),
    ('food-restaurant', 'sweet-shops',     'Sweet Shops',    100),
    ('health-medical', 'ambulance-services', 'Ambulance Services', 10),
    ('health-medical', 'clinics',            'Clinics',            20),
    ('health-medical', 'dental-clinics',     'Dental Clinics',     30),
    ('health-medical', 'doctors',            'Doctors',            40),
    ('health-medical', 'eye-clinics',        'Eye Clinics',        50),
    ('health-medical', 'hospitals',          'Hospitals',          60),
    ('health-medical', 'labs',               'Labs',               70),
    ('health-medical', 'medical-stores',     'Medical Stores',     80),
    ('health-medical', 'pharmacies',         'Pharmacies',         90),
    ('health-medical', 'physiotherapy',      'Physiotherapy',     100),
    ('home-services', 'ac-repair',        'AC Repair',        10),
    ('home-services', 'appliance-repair', 'Appliance Repair', 20),
    ('home-services', 'carpenter',        'Carpenter',        30),
    ('home-services', 'electricians',     'Electricians',     40),
    ('home-services', 'home-cleaning',    'Home Cleaning',    50),
    ('home-services', 'mason',            'Mason',            60),
    ('home-services', 'painter',          'Painter',          70),
    ('home-services', 'pest-control',     'Pest Control',     80),
    ('home-services', 'plumbers',         'Plumbers',         90),
    ('hotels-travel', 'guest-houses',        'Guest Houses',        10),
    ('hotels-travel', 'hotels',              'Hotels',              20),
    ('hotels-travel', 'ticketing-agents',    'Ticketing Agents',    30),
    ('hotels-travel', 'tour-operators',      'Tour Operators',      40),
    ('hotels-travel', 'travel-agencies',     'Travel Agencies',     50),
    ('hotels-travel', 'umrah-hajj-services', 'Umrah/Hajj Services', 60),
    ('hotels-travel', 'visa-consultants',    'Visa Consultants',    70),
    ('it-technology', 'app-development',   'App Development',   10),
    ('it-technology', 'computer-shops',    'Computer Shops',    20),
    ('it-technology', 'cyber-security',    'Cyber Security',    30),
    ('it-technology', 'digital-marketing', 'Digital Marketing', 40),
    ('it-technology', 'hosting-companies', 'Hosting Companies', 50),
    ('it-technology', 'it-support',        'IT Support',        60),
    ('it-technology', 'seo-agencies',      'SEO Agencies',      70),
    ('it-technology', 'software-houses',   'Software Houses',   80),
    ('it-technology', 'web-development',   'Web Development',   90),
    ('law-legal-services', 'advocates',         'Advocates',         10),
    ('law-legal-services', 'corporate-lawyers', 'Corporate Lawyers', 20),
    ('law-legal-services', 'family-lawyers',    'Family Lawyers',    30),
    ('law-legal-services', 'law-firms',         'Law Firms',         40),
    ('law-legal-services', 'legal-consultants', 'Legal Consultants', 50),
    ('law-legal-services', 'notary-public',     'Notary Public',     60),
    ('law-legal-services', 'property-lawyers',  'Property Lawyers',  70),
    ('law-legal-services', 'tax-lawyers',       'Tax Lawyers',       80),
    ('manufacturing-industry', 'factories',           'Factories',           10),
    ('manufacturing-industry', 'industrial-supplies', 'Industrial Supplies', 20),
    ('manufacturing-industry', 'machinery',           'Machinery',           30),
    ('manufacturing-industry', 'packaging',           'Packaging',           40),
    ('manufacturing-industry', 'plastic-products',    'Plastic Products',    50),
    ('manufacturing-industry', 'printing-press',      'Printing Press',      60),
    ('manufacturing-industry', 'steel-works',         'Steel Works',         70),
    ('manufacturing-industry', 'textile',             'Textile',             80),
    ('media-advertising', 'advertising-agencies',    'Advertising Agencies',    10),
    ('media-advertising', 'content-writing',         'Content Writing',         20),
    ('media-advertising', 'pr-agencies',             'PR Agencies',             30),
    ('media-advertising', 'printing-agencies',       'Printing Agencies',       40),
    ('media-advertising', 'signboards',              'Signboards',              50),
    ('media-advertising', 'social-media-marketing',  'Social Media Marketing',  60),
    ('media-advertising', 'video-production',        'Video Production',        70),
    ('professional-services', 'business-consultants',  'Business Consultants',  10),
    ('professional-services', 'consultants',           'Consultants',           20),
    ('professional-services', 'freelancers',           'Freelancers',           30),
    ('professional-services', 'graphic-designers',     'Graphic Designers',     40),
    ('professional-services', 'hr-services',           'HR Services',           50),
    ('professional-services', 'recruitment-agencies',  'Recruitment Agencies',  60),
    ('professional-services', 'translation-services',  'Translation Services',  70),
    ('retail-shopping', 'book-stores',    'Book Stores',    10),
    ('retail-shopping', 'clothing',       'Clothing',       20),
    ('retail-shopping', 'electronics',    'Electronics',    30),
    ('retail-shopping', 'furniture',      'Furniture',      40),
    ('retail-shopping', 'general-stores', 'General Stores', 50),
    ('retail-shopping', 'gift-shops',     'Gift Shops',     60),
    ('retail-shopping', 'jewelry',        'Jewelry',        70),
    ('retail-shopping', 'mobile-shops',   'Mobile Shops',   80),
    ('retail-shopping', 'shoes',          'Shoes',          90),
    ('retail-shopping', 'supermarkets',   'Supermarkets',  100),
    ('sports-fitness', 'fitness-centers',   'Fitness Centers',   10),
    ('sports-fitness', 'gyms',              'Gyms',              20),
    ('sports-fitness', 'martial-arts',      'Martial Arts',      30),
    ('sports-fitness', 'personal-trainers', 'Personal Trainers', 40),
    ('sports-fitness', 'sports-shops',      'Sports Shops',      50),
    ('sports-fitness', 'swimming-pools',    'Swimming Pools',    60),
    ('sports-fitness', 'yoga-centers',      'Yoga Centers',      70)
  ) as c(parent_slug, slug, name, sort_order)
  join categories p on p.slug = c.parent_slug
on conflict (slug) do update
   set parent_id  = excluded.parent_id,
       name       = excluded.name,
       sort_order = excluded.sort_order
 where categories.parent_id is null
   and categories.name in (
     'Restaurants', 'Doctors & Clinics', 'Hospitals', 'Pharmacies', 'Beauty Salons & Spas',
     'Gyms & Fitness', 'Schools & Academies', 'Car Dealers', 'Plumbers', 'Electricians',
     'AC & Appliance Repair', 'Accountants & Tax', 'Hotels & Guest Houses'
   );

-- 0017 starter categories the tree replaces. Removed only while unused by any
-- listing and still under their starter name; otherwise they stay for an editor
-- to merge by hand.
delete from categories c
 where (c.slug, c.name) in (
         ('dentists',       'Dentists'),
         ('real-estate',    'Real Estate'),
         ('car-repair',     'Car Repair'),
         ('lawyers',        'Lawyers'),
         ('travel-agents',  'Travel Agents'),
         ('shopping',       'Shopping & Retail'),
         ('it-services',    'IT & Web Services'),
         ('event-services', 'Events & Wedding'))
   and c.parent_id is null
   and not exists (select 1 from categories k where k.parent_id = c.id)
   and not exists (select 1 from listings l where l.category_id = c.id or l.subcategory_id = c.id);

-- ===========================================================================
-- 2b. Cities the reference site lists that 0017 did not seed
-- ===========================================================================
-- District headquarters are used for district-level entries (Diamer → Chilas,
-- Ghizer → Gahkuch, Jaffarabad → Dera Allah Yar, Lasbela → Uthal).

insert into cities (region_id, slug, name, latitude, longitude)
select g.id, x.slug, x.name, x.lat, x.lng
  from regions g
  join (values
    ('punjab', 'chakwal',          'Chakwal',          32.9328, 72.8630),
    ('punjab', 'dera-ghazi-khan',  'Dera Ghazi Khan',  30.0561, 70.6348),
    ('punjab', 'jhang',            'Jhang',            31.2681, 72.3181),
    ('punjab', 'khanewal',         'Khanewal',         30.3017, 71.9321),
    ('punjab', 'layyah',           'Layyah',           30.9693, 70.9428),
    ('punjab', 'mandi-bahauddin',  'Mandi Bahauddin',  32.5861, 73.4917),
    ('punjab', 'muzaffargarh',     'Muzaffargarh',     30.0736, 71.1805),
    ('punjab', 'okara',            'Okara',            30.8138, 73.4534),
    ('punjab', 'rawat',            'Rawat',            33.4960, 73.1960),
    ('punjab', 'toba-tek-singh',   'Toba Tek Singh',   30.9709, 72.4827),
    ('punjab', 'vehari',           'Vehari',           30.0452, 72.3489),
    ('sindh', 'badin',             'Badin',            24.6559, 68.8370),
    ('sindh', 'jacobabad',         'Jacobabad',        28.2769, 68.4514),
    ('sindh', 'khairpur',          'Khairpur',         27.5295, 68.7592),
    ('sindh', 'mirpur-khas',       'Mirpur Khas',      25.5276, 69.0111),
    ('sindh', 'thatta',            'Thatta',           24.7461, 67.9235),
    ('khyber-pakhtunkhwa', 'bannu',     'Bannu',     32.9854, 70.6027),
    ('khyber-pakhtunkhwa', 'charsadda', 'Charsadda', 34.1482, 71.7406),
    ('khyber-pakhtunkhwa', 'haripur',   'Haripur',   33.9946, 72.9106),
    ('khyber-pakhtunkhwa', 'kohat',     'Kohat',     33.5869, 71.4429),
    ('khyber-pakhtunkhwa', 'mansehra',  'Mansehra',  34.3300, 73.1968),
    ('khyber-pakhtunkhwa', 'swat',      'Swat',      34.7470, 72.3570),
    ('balochistan', 'chaman',     'Chaman',     30.9210, 66.4597),
    ('balochistan', 'jaffarabad', 'Jaffarabad', 28.3736, 68.3502),
    ('balochistan', 'khuzdar',    'Khuzdar',    27.8119, 66.6100),
    ('balochistan', 'lasbela',    'Lasbela',    25.8000, 66.6200),
    ('balochistan', 'panjgur',    'Panjgur',    26.9644, 64.0903),
    ('balochistan', 'sibi',       'Sibi',       29.5430, 67.8773),
    ('balochistan', 'turbat',     'Turbat',     26.0023, 63.0440),
    ('balochistan', 'zhob',       'Zhob',       31.3406, 69.4494),
    ('gilgit-baltistan', 'diamer', 'Diamer', 35.4206, 74.0950),
    ('gilgit-baltistan', 'ghizer', 'Ghizer', 36.1667, 73.7667),
    ('gilgit-baltistan', 'hunza',  'Hunza',  36.3167, 74.6500),
    ('gilgit-baltistan', 'skardu', 'Skardu', 35.2971, 75.6333)
  ) as x(region_slug, slug, name, lat, lng) on g.slug = x.region_slug
 where not exists (select 1 from location_slugs l where l.slug = x.slug);

-- ===========================================================================
-- 3. search_listings — a category filter also matches its child categories
-- ===========================================================================
-- Identical to 0012_search_performance.sql except for the category predicate.
-- Same signature and result columns, so existing grants and callers are kept.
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
    else                     'l.published_at desc nulls last, l.id'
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
-- 4. Settings read by the header, footer and homepage
-- ===========================================================================

insert into settings (key, value, "group") values
  ('brand.name_accent',          to_jsonb(''::text), 'brand'),
  ('brand.logo_light_media_id',  to_jsonb(''::text), 'brand'),
  ('brand.logo_dark_media_id',   to_jsonb(''::text), 'brand'),
  ('header.login_label',         to_jsonb('Login'::text), 'header'),
  ('header.login_url',           to_jsonb('/login'::text), 'header'),
  ('header.register_label',      to_jsonb('Sign Up'::text), 'header'),
  ('header.register_url',        to_jsonb('/register'::text), 'header'),
  ('header.cta_label',           to_jsonb('Add Listing'::text), 'header'),
  ('header.cta_url',             to_jsonb('/dashboard/listings/new'::text), 'header'),
  ('footer.tagline',             to_jsonb('Covering All of Pakistan From Karachi to Lahore, Islamabad to Peshawar'::text), 'footer'),
  ('footer.locations_heading',   to_jsonb('Locations'::text), 'footer'),
  ('footer.links_heading',       to_jsonb('Useful Links'::text), 'footer'),
  ('footer.newsletter_heading',  to_jsonb('Newsletter'::text), 'footer'),
  ('footer.newsletter_text',     to_jsonb('Subscribe for local business updates'::text), 'footer'),
  ('footer.newsletter_placeholder', to_jsonb('Email'::text), 'footer'),
  ('footer.newsletter_button',   to_jsonb('Subscribe'::text), 'footer'),
  ('contact.phone',              to_jsonb(''::text), 'contact'),
  ('contact.address',            to_jsonb(''::text), 'contact'),
  ('social.facebook',            to_jsonb(''::text), 'social'),
  ('social.instagram',           to_jsonb(''::text), 'social'),
  ('social.x',                   to_jsonb(''::text), 'social'),
  ('social.linkedin',            to_jsonb(''::text), 'social'),
  ('social.youtube',             to_jsonb(''::text), 'social')
on conflict (key) do nothing;

-- The site keeps the RankYouSite brand. An earlier draft of this migration
-- (shipped as update_0017_to_0018.sql) renamed the 0013 defaults to SmartBizDir
-- and pointed the social links at SmartBizDir's accounts; if that draft was
-- run, put back exactly what it changed. Rows an admin has edited since are
-- left alone.
update settings set value = to_jsonb('RankYouSite'::text)
 where key = 'brand.name' and value = to_jsonb('SmartBizDir'::text);
update settings set value = to_jsonb('rankyousite.com'::text)
 where key = 'brand.domain' and value = to_jsonb('smartbizdir.com'::text);
update settings set value = to_jsonb('Find trusted local businesses near you.'::text)
 where key = 'brand.tagline'
   and value = to_jsonb('Discover, compare, and contact local businesses across Pakistan.'::text);
update settings set value = to_jsonb('RankYouSite'::text)
 where key = 'footer.copyright' and value = to_jsonb('Smart Biz Dir – All rights reserved'::text);
update settings set value = to_jsonb('RankYouSite — local business directory'::text)
 where key = 'seo.default_title'
   and value = to_jsonb('Business Directory Pakistan | Find Local Services'::text);
update settings set value = to_jsonb('Search local businesses by name, category and city, with real addresses, opening hours and reviews.'::text)
 where key = 'seo.default_description'
   and value = to_jsonb('Explore Business Directory Pakistan to find restaurants, doctors, shops, professionals, and local services by category, city, or area.'::text);
update settings set value = to_jsonb(''::text)
 where key = 'brand.name_accent' and value = to_jsonb('Dir'::text);
update settings set value = to_jsonb(''::text)
 where (key, value) in (
   ('social.facebook',  to_jsonb('https://www.facebook.com/smartbizdir/'::text)),
   ('social.instagram', to_jsonb('https://www.instagram.com/smartbizdir/'::text)),
   ('social.x',         to_jsonb('https://x.com/smartbizdir'::text)));

-- The draft also seeded SmartBizDir's customers as testimonial names (no
-- quotes). Remove them while they still have no quote.
delete from section_items i
 using page_sections s, pages p
 where i.section_id = s.id and s.page_id = p.id and p.slug = 'home'
   and s.section_key = 'testimonials' and i.body is null and i.image_id is null
   and (i.title, i.subtitle) in (
     ('Mudassir', 'Business Owner'), ('Asad Saleem', 'Business Owner'),
     ('Aqsa Asghar', 'Developer'), ('Zunaira', 'Business Owner'),
     ('Mateen Awan', 'Business Owner'));

-- ===========================================================================
-- 5. Menus
-- ===========================================================================
-- The header and mobile menus are replaced only while they still hold exactly
-- the 0013 default links. The two footer columns become "Locations" and
-- "Useful Links"; "Explore" is removed only if it is still the 0013 default.

do $$
declare
  m        record;
  current  text[];
  defaults text[];
begin
  for m in
    select mn.id, mn.location::text as location
      from menus mn
     where (mn.location::text, mn.name) in (('header', 'Primary'), ('mobile', 'Mobile'))
  loop
    select coalesce(array_agg(url order by url), '{}') into current
      from menu_items where menu_id = m.id;
    if m.location = 'header' then
      defaults := array['/blog', '/categories', '/contact', '/listings'];
    else
      defaults := array['/about', '/blog', '/categories', '/contact', '/dashboard/listings/new', '/listings'];
    end if;
    if current = defaults then
      delete from menu_items where menu_id = m.id;
    end if;
  end loop;
end $$;

insert into menus (location, name) values
  ('footer', 'Locations'),
  ('footer', 'Useful Links')
on conflict (location, name) do nothing;

delete from menus mn
 where mn.location = 'footer'
   and (mn.name, (select coalesce(array_agg(url order by url), '{}') from menu_items where menu_id = mn.id))
       in (('Explore', array['/categories', '/listings', '/search']),
           ('Company', array['/about', '/blog', '/contact', '/login']));

-- Filled only while empty, like 0013, so admin edits are never duplicated.
insert into menu_items (menu_id, label, url, sort_order)
select m.id, i.label, i.url, i.sort_order
  from (values
    ('header', 'Primary',      'Home',       '/',         10),
    ('header', 'Primary',      'Listing',    '/listings', 20),
    ('header', 'Primary',      'Blog',       '/blog',     30),
    ('header', 'Primary',      'About Us',   '/about',    40),
    ('header', 'Primary',      'Contact Us', '/contact',  50),
    ('mobile', 'Mobile',       'Home',       '/',         10),
    ('mobile', 'Mobile',       'Listing',    '/listings', 20),
    ('mobile', 'Mobile',       'Blog',       '/blog',     30),
    ('mobile', 'Mobile',       'About us',   '/about',    40),
    ('mobile', 'Mobile',       'Contact us', '/contact',  50),
    ('footer', 'Useful Links', 'About us',   '/about',    10),
    ('footer', 'Useful Links', 'Contact us', '/contact',  20),
    ('footer', 'Useful Links', 'FAQ',        '/#faq',     30)
  ) as i(location, menu_name, label, url, sort_order)
  join menus m on m.location = i.location::menu_location and m.name = i.menu_name
 where not exists (select 1 from menu_items x where x.menu_id = m.id);

-- Location links only for cities that exist, so the footer never links to a 404.
insert into menu_items (menu_id, label, url, sort_order)
select m.id, c.name, '/city/' || c.slug, i.sort_order
  from (values ('karachi', 10), ('lahore', 20), ('multan', 30), ('rawalpindi', 40), ('islamabad', 50))
       as i(slug, sort_order)
  join cities c on c.slug = i.slug
  join menus m on m.location = 'footer' and m.name = 'Locations'
 where not exists (select 1 from menu_items x where x.menu_id = m.id);

-- ===========================================================================
-- 6. Homepage sections
-- ===========================================================================
-- Existing 0013 sections keep their keys and are rewritten only while they still
-- carry their 0013 heading. New sections are inserted when missing.

update page_sections s
   set heading = x.heading, subheading = x.subheading, cta_label = x.cta_label,
       cta_url = x.cta_url, item_limit = x.item_limit, sort_order = x.sort_order,
       background_variant = x.background_variant, settings = x.settings::jsonb
  from pages p,
       (values
         ('hero', 'Find trusted local businesses',
            'Pakistan''s #1 Business Directory – Find Local Businesses',
            'Business Directory Pakistan helps you find verified businesses, restaurants, shops, and local services across Pakistan.',
            null, null, null::int, 10, 'navy',
            '{"what_label":"What","what_placeholder":"Ex: restaurant, lawyer, gym...","where_label":"Where","where_placeholder":"City or Area","button_label":"Search listings","overlay":"medium"}'),
         ('featured', 'Newest listings',
            'Top-Rated Businesses in Your Area',
            'Find trusted local businesses reviewed by real customers across Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad, and other cities of Pakistan.',
            null, null, 6, 20, 'white',
            '{"sort":"rating","autoplay":true,"show_phone":true,"show_status":true,"empty_title":"No businesses listed yet","empty_text":"Be the first to add your business to the directory."}'),
         ('cities', 'Popular cities',
            'Browse Businesses by City',
            'Find local businesses and service providers in major cities across Pakistan. Select a city to explore available categories and business listings.',
            null, null, 4, 50, 'white', '{}'),
         ('categories', 'Browse by category',
            'Popular Services People Search for in Pakistan',
            'From daily essentials to specialized services, these are the categories people search for most often across Pakistan.',
            null, null, null::int, 60, 'white', '{"title_case":true}'),
         ('cta', 'Own a business?',
            'Submit Your Listing Today!',
            'List your business on {brand} for free and start reaching customers who are searching for services like yours.',
            'Add Your Business — It''s Free', '/dashboard/listings/new', null::int, 140, 'brand',
            '{"layout":"banner"}')
       ) as x(section_key, old_heading, heading, subheading, cta_label, cta_url, item_limit,
              sort_order, background_variant, settings)
 where p.id = s.page_id and p.slug = 'home'
   and s.section_key = x.section_key and s.heading = x.old_heading;

insert into page_sections
  (page_id, section_key, section_type, sort_order, heading, subheading, body,
   cta_label, cta_url, item_limit, background_variant, settings)
select p.id, x.section_key, x.section_type::section_type, x.sort_order, x.heading, x.subheading,
       x.body, x.cta_label, x.cta_url, x.item_limit, x.background_variant, x.settings::jsonb
  from pages p
  cross join (values
    ('hero', 'hero_search', 10,
       'Pakistan''s #1 Business Directory – Find Local Businesses',
       'Business Directory Pakistan helps you find verified businesses, restaurants, shops, and local services across Pakistan.',
       null, null, null, null::int, 'navy',
       '{"what_label":"What","what_placeholder":"Ex: restaurant, lawyer, gym...","where_label":"Where","where_placeholder":"City or Area","button_label":"Search listings","overlay":"medium"}'),
    ('featured', 'featured_listings', 20,
       'Top-Rated Businesses in Your Area',
       'Find trusted local businesses reviewed by real customers across Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad, and other cities of Pakistan.',
       null, null, null, 6, 'white',
       '{"sort":"rating","autoplay":true,"show_phone":true,"show_status":true,"empty_title":"No businesses listed yet","empty_text":"Be the first to add your business to the directory."}'),
    ('intro', 'image_text', 30,
       'Find Trusted Local Businesses Across Pakistan',
       'Explore verified listings, compare services, and connect with the right business in your city — all in one place.',
       E'{brand} is a trusted Business Directory Pakistan platform that helps residents discover reliable local businesses and services in their city. Whether you need a restaurant in Lahore, a doctor in Islamabad, a plumber in Rawalpindi, a travel agency in Karachi, or a local shop near your area, this online business directory helps you explore relevant listings from one convenient place. With listings covering major cities as well as smaller towns across Pakistan, users can quickly narrow down their search by category, location, or service type.\n\nEach business profile on this business search platform provides useful details such as the business name, category, location, phone number, opening status, services offered, website link, and customer reviews. Instead of searching through multiple websites and social media pages, visitors can compare verified businesses side by side and contact them directly, saving time and effort. This makes it easier to make informed decisions before visiting a shop, booking a service, or reaching out to a professional.\n\n{brand} also gives Pakistani business owners an opportunity to build an online presence and reach customers who are already searching for their services. Adding a business listing is simple and free, and businesses can showcase their important details, working hours, and contact information to customers across Pakistan through this local business directory. This helps small and local businesses compete alongside larger, more established brands online.',
       null, null, null::int, 'white', '{"image_position":"left"}'),
    ('why_choose', 'value_props', 40,
       'Why Choose {brand} for Local Business Search?',
       'Looking for a business shouldn''t mean scrolling through endless results. {brand} sorts listings by category and location for faster, more relevant results.',
       null, null, null, null::int, 'white', '{"title_case":true,"numbered":false}'),
    ('cities', 'taxonomy_grid', 50,
       'Browse Businesses by City',
       'Find local businesses and service providers in major cities across Pakistan. Select a city to explore available categories and business listings.',
       null, null, null, 4, 'white', '{}'),
    ('categories', 'featured_categories', 60,
       'Popular Services People Search for in Pakistan',
       'From daily essentials to specialized services, these are the categories people search for most often across Pakistan.',
       null, null, null, null::int, 'white', '{"title_case":true}'),
    ('how_it_works', 'value_props', 70,
       'How Does {brand} Work?',
       '{brand} is a trusted Business Directory Pakistan — helping users search, compare, and connect with local businesses quickly and easily.',
       null, null, null, null::int, 'muted', '{"title_case":true,"numbered":false}'),
    ('grow', 'cta_banner', 80,
       'Grow your local visibility with a business listing',
       'Customers search online before choosing a local service provider. A complete profile helps them find you first.',
       null, 'Add Your Business — It''s Free', '/dashboard/listings/new', null::int, 'white',
       '{"layout":"cards"}'),
    ('testimonials', 'testimonials', 90,
       'What Our Users Are Saying',
       'Business owners and customers across Pakistan trust {brand} for finding reliable local services and businesses.',
       null, null, null, null::int, 'white', '{}'),
    ('guidance', 'image_text', 100,
       'Helping Customers Make Better Local Choices',
       'Use each listing to compare your options, then confirm the details that matter before you visit or book.',
       E'Every profile on {brand} brings together the details people usually look for across several websites: what a business does, where it is, when it is open and how to reach it. Business owners provide and update this information, so it is always worth checking that it is current.\n\nFor medical, financial, legal and other important services, confirm opening hours, prices, qualifications or licences, availability and service terms with the business directly before you visit, book or pay.\n\nIf you notice a phone number, address, opening time or any other detail that is wrong or out of date, let us know through our contact page so we can review and correct the listing.',
       'Report incorrect information', '/contact', null::int, 'white', '{"image_position":"right"}'),
    ('listing_cta', 'cta_banner', 110,
       'Get Your Business in Front of Thousands',
       'Create a free profile on {brand} and reach customers across Pakistan who are already searching for businesses like yours.',
       null, 'Add Your Business — It''s Free', '/dashboard/listings/new', null::int, 'navy',
       '{"layout":"banner"}'),
    ('faq', 'faq', 120,
       'Frequently Asked Questions',
       'Answers to common questions about finding businesses and listing your business on {brand}.',
       null, null, null, null::int, 'white', '{"open_first":true,"single_open":true}'),
    ('guides', 'blog_grid', 130,
       'Business Tips & Local Guides',
       'Practical advice for customers and business owners, from choosing a trusted service provider to growing your local visibility.',
       null, 'View all articles', '/blog', 3, 'white', '{"show_dates":true}'),
    ('cta', 'cta_banner', 140,
       'Submit Your Listing Today!',
       'List your business on {brand} for free and start reaching customers who are searching for services like yours.',
       null, 'Add Your Business — It''s Free', '/dashboard/listings/new', null::int, 'brand',
       '{"layout":"banner"}')
  ) as x(section_key, section_type, sort_order, heading, subheading, body, cta_label, cta_url,
         item_limit, background_variant, settings)
 where p.slug = 'home'
on conflict (page_id, section_key) do nothing;

-- ===========================================================================
-- 7. Homepage section items
-- ===========================================================================
-- Seeded only into a section that has no items yet. ref_id is looked up by
-- slug; when the category or city does not exist the item keeps working through
-- its fallback link (see src/lib/home.ts) until an editor points it elsewhere.

insert into section_items (section_id, sort_order, ref_type, ref_id, title, subtitle, body, icon, url)
select s.id, i.sort_order, i.ref_type,
       case i.ref_type
         when 'category' then (select c.id from categories c where c.slug = i.ref_slug)
         when 'city'     then (select c.id from cities c where c.slug = i.ref_slug)
       end,
       i.title, i.subtitle, i.body, i.icon, i.url
  from (values
    -- Hero category tiles
    ('hero', 10, 'category', 'food-restaurant',          'Restaurants',          null, null, 'utensils',       null),
    ('hero', 20, 'category', 'retail-shopping',          'Shopping & Retail',    null, null, 'shopping-bag',   null),
    ('hero', 30, 'category', 'education-training',       'Education & Training', null, null, 'tent',           null),
    ('hero', 40, 'category', 'hotels-travel',            'Hotels & Travel',      null, null, 'bed-double',     null),
    ('hero', 50, 'category', 'construction-real-estate', 'Real Estate',          null, null, 'house',          null),
    ('hero', 60, 'category', 'law-legal-services',       'Legal Services',       null, null, 'gavel',          null),
    -- Why choose
    ('why_choose', 10, null, null, 'Filter by Location and Service', null,
       'Select the exact service you''re looking for along with your city or nearby area. This helps you skip unrelated listings and reach businesses that actually match your needs.',
       'search-check', null),
    ('why_choose', 20, null, null, 'Check Complete Business Info', null,
       'View contact numbers, categories, addresses, current opening status, photos, and other profile details — all before you decide to reach out.',
       'message-circle', null),
    ('why_choose', 30, null, null, 'Reach Out Directly', null,
       'Contact the business by phone, visit their website, or check their exact location on the map. No third-party booking or unnecessary steps involved in the process.',
       'calendar-check', null),
    -- City mosaic: Lahore (wide), Karachi / Multan, Islamabad (wide)
    ('cities', 10, 'city', 'lahore',    null, null, null, null, null),
    ('cities', 20, 'city', 'karachi',   null, null, null, null, null),
    ('cities', 30, 'city', 'multan',    null, null, null, null, null),
    ('cities', 40, 'city', 'islamabad', null, null, null, null, null),
    -- Popular services
    ('categories', 10, 'category', 'food-restaurant', 'Restaurants and Food Services', null,
       'Find restaurants, cafés, bakeries, fast-food outlets, caterers, home chefs, and other food businesses in your city.',
       'utensils', null),
    ('categories', 20, 'category', 'health-medical', 'Health and Medical Services', null,
       'Explore doctors, clinics, dental practices, laboratories, pharmacies, physiotherapists, and other healthcare-related listings.',
       'hand-heart', null),
    ('categories', 30, 'category', 'home-services', 'Home Repair and Maintenance', null,
       'Find plumbers, electricians, AC technicians, carpenters, painters, and other home service providers near you.',
       'house', null),
    ('categories', 40, 'category', 'education-training', 'Education and Training', null,
       'Discover schools, colleges, tuition centers, language institutes, and training academies for every stage of learning.',
       'graduation-cap', null),
    ('categories', 50, 'category', 'hotels-travel', 'Travel and Accommodation', null,
       'Compare hotels, guest houses, travel agencies, tour operators, and Umrah and Hajj services for your next trip.',
       'plane', null),
    ('categories', 60, 'category', 'professional-services', 'Professional and Business Services', null,
       'Connect with consultants, designers, recruitment agencies, translators, and other professionals who help businesses grow.',
       'briefcase', null),
    -- How it works
    ('how_it_works', 10, null, null, 'Search & Discover', null,
       'Type in what you''re looking for — a restaurant, doctor, lawyer, or any local service. Filter by city, category, or rating to find exactly what you need.',
       'search-check', null),
    ('how_it_works', 20, null, null, 'Read Reviews & Compare', null,
       'Browse detailed business profiles with real customer reviews, contact info, and location maps — all in one place. Fast, free, and trusted across Pakistan.',
       'message-circle', null),
    ('how_it_works', 30, null, null, 'Connect & Visit', null,
       'Call, message, or get directions to the business directly from the listing. No middleman, no hassle — just direct connection.',
       'calendar-check', null),
    -- Grow your visibility: one paragraph card, one checklist card (icon = bullet)
    ('grow', 10, null, null, 'Why a Complete Profile Matters', null,
       E'Customers increasingly search online before choosing a local service provider. A complete business profile helps potential customers understand what your business offers, where it operates, and how they can contact you.\n\nBusiness owners can use {brand} to present their company name, service category, business description, phone number, address, operating hours, images, website, and other useful details. Accurate and complete information can make a listing more helpful to customers and improve confidence before they make contact.',
       null, null),
    ('grow', 20, null, null, 'What Should a Complete Business Profile Include?', null,
       E'Accurate business name and category\nOriginal service description\nCurrent phone number and address\nOpening and closing hours\nClear business or service images\nWebsite and social media details\nService areas and available facilities',
       'check', null),
    -- FAQ
    ('faq', 10, null, null, 'What is {brand}?', null,
       '{brand} is an online business directory for Pakistan. It helps people find local businesses and service providers by category and city, and gives business owners a free way to be found online.',
       null, null),
    ('faq', 20, null, null, 'Is {brand} free to use?', null,
       'Yes. Searching the directory, browsing categories and cities, and viewing business profiles is free. You do not need an account to look up a business.',
       null, null),
    ('faq', 30, null, null, 'Is {brand} free for business submissions?', null,
       'Yes. Creating an account and submitting your business listing costs nothing. Each new listing is reviewed by our team before it is published.',
       null, null),
    ('faq', 40, null, null, 'How can I find a business near me?', null,
       'Use the search bar at the top of the homepage: choose what you are looking for, select your city, and press Search. You can also browse businesses by city or by category.',
       null, null),
    ('faq', 50, null, null, 'What information is available on a business listing?', null,
       'A listing can show the business name, category, address, city, phone number, email, website, opening hours, photos, social media links and customer reviews. Each business decides which details to provide, so some profiles are more complete than others.',
       null, null),
    ('faq', 60, null, null, 'Which cities does {brand} cover?', null,
       '{brand} lists businesses across Pakistan, from large cities such as Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad, Multan, Peshawar and Quetta to smaller towns. You can browse the businesses listed in any city from its city page.',
       null, null),
    ('faq', 70, null, null, 'Does {brand} verify every business listing?', null,
       'Every new listing is reviewed by our team before it goes live, and a listing marked as verified has had its details confirmed. Details can still change, so contact the business to confirm prices and availability before you visit.',
       null, null),
    ('faq', 80, null, null, 'How should I choose a local service provider?', null,
       'Compare a few businesses in the same category: look at their services, location, opening hours, photos and reviews, then contact your shortlist to ask about prices, experience and availability before you decide.',
       null, null),
    ('faq', 90, null, null, 'How can I update my business listing?', null,
       'Sign in and open your dashboard, where you can edit your listing details, opening hours and photos at any time.',
       null, null),
    ('faq', 100, null, null, 'How can incorrect business information be reported?', null,
       'Send us a message through the contact page with the business name and the detail that needs correcting. Our team reviews every report and updates the listing.',
       null, null),
    ('faq', 110, null, null, 'Can I contact businesses directly?', null,
       'Yes. {brand} does not act as a middleman. Use the phone number, email, website or address on a business profile to contact the business directly.',
       null, null)
  ) as i(section_key, sort_order, ref_type, ref_slug, title, subtitle, body, icon, url)
  join page_sections s on s.section_key = i.section_key
  join pages p on p.id = s.page_id and p.slug = 'home'
 where not exists (select 1 from section_items x where x.section_id = s.id);


-- =====================================================================
-- 0022_seo_strategy_urls.sql
-- =====================================================================

-- 0022 — URL structure from the SEO strategy
--
-- Three public routes moved (next.config.ts 301s the old paths):
--   /listings   -> /business-directory
--   /categories -> /business-categories
--   /services   -> /seo-services
-- This carries the SEO manager overrides (seo_meta.route) and any menu links
-- across, so an editor's title/description and the navigation keep working
-- without a redirect hop. It also creates the three blog categories that
-- back the guide clusters at /blog/business-directory, /blog/seo and
-- /blog/digital-marketing (src/lib/blog-clusters.ts).
--
-- Safe to re-run.


update seo_meta set route = '/business-directory'
 where route = '/listings'
   and not exists (select 1 from seo_meta where route = '/business-directory');
update seo_meta set route = '/business-categories'
 where route = '/categories'
   and not exists (select 1 from seo_meta where route = '/business-categories');
update seo_meta set route = '/seo-services'
 where route = '/services'
   and not exists (select 1 from seo_meta where route = '/seo-services');

-- Exact paths and their query-string variants (e.g. /listings?city=lahore).
update menu_items set url = regexp_replace(url, '^/listings(?=$|[?#])', '/business-directory')
 where url ~ '^/listings($|[?#])';
update menu_items set url = regexp_replace(url, '^/categories(?=$|[?#])', '/business-categories')
 where url ~ '^/categories($|[?#])';
update menu_items set url = regexp_replace(url, '^/services(?=$|[?#])', '/seo-services')
 where url ~ '^/services($|[?#])';

insert into blog_categories (slug, name, description, sort_order)
values
  ('business-directory', 'Business directory guides',
   'How business listings, directories and citations help customers find you.', 1),
  ('seo', 'SEO guides',
   'Practical guides to ranking a website: technical, on-page, local SEO and links.', 2),
  ('digital-marketing', 'Digital marketing guides',
   'Growing a business online with content, search and outreach.', 3)
on conflict (slug) do nothing;

-- The site-wide defaults, where nobody has edited them since 0013, become the
-- strategy's home title and description.
update settings set value = to_jsonb('RankYouSite | Business Directory & SEO Services'::text)
 where key = 'seo.default_title'
   and value = to_jsonb('RankYouSite — local business directory'::text);
update settings set value = to_jsonb('List your business, get discovered online, and grow with SEO and digital marketing. Explore businesses worldwide or promote your own.'::text)
 where key = 'seo.default_description'
   and value = to_jsonb('Search local businesses by name, category and city, with real addresses, opening hours and reviews.'::text);


-- The pages rows behind the moved routes point at their new paths, and the
-- /seo-services header seeded in 0018 (Pakistan-only copy) is cleared where
-- nobody has edited it, so the page's own global copy shows.
update pages set route_pattern = '/business-directory' where route_pattern = '/listings';
update pages set route_pattern = '/business-categories' where route_pattern = '/categories';
update pages set route_pattern = '/seo-services' where route_pattern = '/services';
update page_sections s set heading = null, subheading = null
  from pages p
 where p.id = s.page_id and p.slug = 'services' and s.section_key = 'header'
   and s.heading = 'SEO services for local businesses'
   and s.subheading like '% helps businesses across Pakistan get found on Google%';


-- =====================================================================
-- 0023_seed_europe.sql
-- =====================================================================

-- 0023 — starter locations for Europe
--
-- The homepage "Browse Businesses by City" section groups the top cities by
-- market: Pakistan, the UK, the USA, the UAE and Europe. Pakistan, the UK, the
-- USA and the UAE are seeded by 0017, 0018 and 0021; this adds the European
-- cities so their tiles have city pages to link to. It mirrors
-- src/lib/starter-data.ts, which the admin "Load starter data" button inserts.
-- All of it is ordinary content: admin can rename, feature or delete any row.
--
-- Location slugs are unique across countries, regions and cities (0007
-- trigger), so where a region and its main city share a name the region slug
-- carries a suffix: berlin-state / berlin, madrid-community / madrid.
--
-- Safe to re-run. Locations use "where not exists" rather than
-- "on conflict", for the same reason as 0017: the cross-level slug trigger
-- raises before an ON CONFLICT arbiter would be consulted.
-- Coordinates are city centres, good enough for distance and "near me".


insert into countries (slug, name, iso2, iso3, phone_code, latitude, longitude)
select c.slug, c.name, c.iso2, c.iso3, c.phone_code, c.lat, c.lng
  from (values
    ('france',      'France',      'FR', 'FRA', '+33', 46.2276,  2.2137),
    ('germany',     'Germany',     'DE', 'DEU', '+49', 51.1657, 10.4515),
    ('spain',       'Spain',       'ES', 'ESP', '+34', 40.4637, -3.7492),
    ('italy',       'Italy',       'IT', 'ITA', '+39', 41.8719, 12.5674),
    ('netherlands', 'Netherlands', 'NL', 'NLD', '+31', 52.1326,  5.2913)
  ) as c(slug, name, iso2, iso3, phone_code, lat, lng)
 where not exists (select 1 from location_slugs l where l.slug = c.slug)
   and not exists (select 1 from countries x where x.iso2 = c.iso2 or x.iso3 = c.iso3);

insert into regions (country_id, slug, name, code, latitude, longitude)
select c.id, r.slug, r.name, r.code, r.lat, r.lng
  from countries c
  join (values
    ('france',      'ile-de-france',    'Île-de-France',        'IDF', 48.8499,  2.6370),
    ('germany',     'berlin-state',     'Berlin',               'BE',  52.5200, 13.4050),
    ('germany',     'bavaria',          'Bavaria',              'BY',  48.7904, 11.4979),
    ('spain',       'madrid-community', 'Community of Madrid',  'MD',  40.4168, -3.7038),
    ('spain',       'catalonia',        'Catalonia',            'CT',  41.5912,  1.5209),
    ('italy',       'lazio',            'Lazio',                '62',  41.6552, 12.9896),
    ('italy',       'lombardy',         'Lombardy',             '25',  45.4791,  9.8452),
    ('netherlands', 'north-holland',    'North Holland',        'NH',  52.5206,  4.7885)
  ) as r(country_slug, slug, name, code, lat, lng) on c.slug = r.country_slug
 where not exists (select 1 from location_slugs l where l.slug = r.slug);

insert into cities (region_id, slug, name, latitude, longitude, is_featured)
select g.id, x.slug, x.name, x.lat, x.lng, x.featured
  from regions g
  join countries c on c.id = g.country_id
  join (values
    ('france',      'ile-de-france',    'paris',     'Paris',     48.8566,  2.3522, true),
    ('germany',     'berlin-state',     'berlin',    'Berlin',    52.5200, 13.4050, true),
    ('germany',     'bavaria',          'munich',    'Munich',    48.1351, 11.5820, false),
    ('spain',       'madrid-community', 'madrid',    'Madrid',    40.4168, -3.7038, true),
    ('spain',       'catalonia',        'barcelona', 'Barcelona', 41.3874,  2.1686, false),
    ('italy',       'lazio',            'rome',      'Rome',      41.9028, 12.4964, true),
    ('italy',       'lombardy',         'milan',     'Milan',     45.4642,  9.1900, false),
    ('netherlands', 'north-holland',    'amsterdam', 'Amsterdam', 52.3676,  4.9041, true)
  ) as x(country_slug, region_slug, slug, name, lat, lng, featured)
    on c.slug = x.country_slug and g.slug = x.region_slug
 where not exists (select 1 from location_slugs l where l.slug = x.slug);


-- =====================================================================
-- 0024_header_menu_order.sql
-- =====================================================================

-- 0024 — header menu order: Home, Services, Listing, Free SEO Tools, Blog, About Us, Contact
--
-- The header renders the Services and Free SEO Tools menus in place of a menu
-- link to their hub (/seo-services, /free-tools), so adding those two links
-- lets them sit between the other items instead of after them. The mobile
-- drawer follows the same rule for its sections. "Contact Us" becomes "Contact".
--
-- Safe to re-run, and it never overwrites an admin edit: a menu is changed only
-- while it still holds exactly the links 0021 seeded (with 0022's URLs).


with pristine as (
  select m.id, d.location
    from menus m
    join (values
      ('header', 'Primary', array['Home /', 'About Us /about', 'Blog /blog',
                                  'Listing /business-directory', 'Contact Us /contact']),
      ('mobile', 'Mobile',  array['Home /', 'About us /about', 'Blog /blog',
                                  'Listing /business-directory', 'Contact us /contact'])
    ) as d(location, name, items)
      on m.location = d.location::menu_location and m.name = d.name
   where (select array_agg(i.label || ' ' || i.url order by i.url collate "C")
            from menu_items i where i.menu_id = m.id) = d.items
),
moved as (
  update menu_items i
     set label = coalesce(t.label, i.label), sort_order = t.sort_order
    from pristine p
    join (values
      ('/',                  null::text, 10),
      ('/business-directory', null,      30),
      ('/blog',               null,      50),
      ('/about',              null,      60),
      ('/contact',            'Contact', 70)
    ) as t(url, label, sort_order) on true
   where i.menu_id = p.id and i.url = t.url
  returning i.id
)
insert into menu_items (menu_id, label, url, sort_order)
select p.id, n.label, n.url, n.sort_order
  from pristine p
  cross join (values
    ('Services',       '/seo-services', 20),
    ('Free SEO Tools', '/free-tools',   40)
  ) as n(label, url, sort_order);


-- =====================================================================
-- 0025_footer_trust_line.sql
-- =====================================================================

-- 0025 — footer trust line
--
-- The text in the pill under the footer blurb, after the five stars, such as
-- "5.0 Google Rating · 500+ Clients Ranked". Blank hides the pill. Seeded
-- blank so the site never claims a rating nobody entered.
--
-- Safe to re-run: an existing value is left alone.

insert into settings (key, value, "group") values
  ('footer.trust_line', to_jsonb(''::text), 'footer')
on conflict (key) do nothing;


-- =====================================================================
-- 0026_brand_name_again.sql
-- =====================================================================

-- 0026 — one brand name, again
--
-- 0018 normalised every stored spelling to "RankYouSite", the name that matches
-- the domain (rankyousite.com). Text edited in admin since then brought the old
-- spellings back: the live Organization schema says "RankYourSite" and the home
-- description says "Rank You Site". Search engines read those as different
-- names, so this repeats 0018's renames with a pattern that also catches the
-- half-spaced forms ("RankYou Site", "Rank YouSite"), and adds blog posts.
--
-- Safe to re-run: each update only touches text that still has an old spelling.

update settings
   set value = to_jsonb(regexp_replace(value #>> '{}', 'Rank ?Your ?Site|Rank You ?Site|RankYou Site', 'RankYouSite', 'gi')),
       updated_at = now()
 where jsonb_typeof(value) = 'string'
   and value #>> '{}' ~* 'Rank ?Your ?Site|Rank You ?Site|RankYou Site';

update page_sections
   set heading    = regexp_replace(heading,    'Rank ?Your ?Site|Rank You ?Site|RankYou Site', 'RankYouSite', 'gi'),
       subheading = regexp_replace(subheading, 'Rank ?Your ?Site|Rank You ?Site|RankYou Site', 'RankYouSite', 'gi'),
       body       = regexp_replace(body,       'Rank ?Your ?Site|Rank You ?Site|RankYou Site', 'RankYouSite', 'gi'),
       cta_label  = regexp_replace(cta_label,  'Rank ?Your ?Site|Rank You ?Site|RankYou Site', 'RankYouSite', 'gi'),
       updated_at = now()
 where concat_ws(' ', heading, subheading, body, cta_label) ~* 'Rank ?Your ?Site|Rank You ?Site|RankYou Site';

update seo_meta
   set title       = regexp_replace(title,       'Rank ?Your ?Site|Rank You ?Site|RankYou Site', 'RankYouSite', 'gi'),
       description = regexp_replace(description, 'Rank ?Your ?Site|Rank You ?Site|RankYou Site', 'RankYouSite', 'gi')
 where concat_ws(' ', title, description) ~* 'Rank ?Your ?Site|Rank You ?Site|RankYou Site';

update menu_items
   set label = regexp_replace(label, 'Rank ?Your ?Site|Rank You ?Site|RankYou Site', 'RankYouSite', 'gi')
 where label ~* 'Rank ?Your ?Site|Rank You ?Site|RankYou Site';

update pages
   set title = regexp_replace(title, 'Rank ?Your ?Site|Rank You ?Site|RankYou Site', 'RankYouSite', 'gi')
 where title ~* 'Rank ?Your ?Site|Rank You ?Site|RankYou Site';

update blog_posts
   set title      = regexp_replace(title,      'Rank ?Your ?Site|Rank You ?Site|RankYou Site', 'RankYouSite', 'gi'),
       standfirst = regexp_replace(standfirst, 'Rank ?Your ?Site|Rank You ?Site|RankYou Site', 'RankYouSite', 'gi'),
       body       = regexp_replace(body,       'Rank ?Your ?Site|Rank You ?Site|RankYou Site', 'RankYouSite', 'gi')
 where concat_ws(' ', title, standfirst, body) ~* 'Rank ?Your ?Site|Rank You ?Site|RankYou Site';


-- =====================================================================
-- 0027_site_content.sql
-- =====================================================================

-- 0027 — site content overrides
--
-- Every piece of copy, every link and every image on the public pages has a
-- default in code (src/lib/content/pages/*.ts). A row here overrides one
-- section of one page: `key` is "<page>.<section>", such as "home.hero", and
-- `data` holds the edited field values. Deleting a row restores the defaults,
-- so the site renders the same with this table empty as it did before it
-- existed. The field schema lives in code, not here, so the app validates
-- every write and drops anything it does not recognise on read.
--
-- Safe to re-run.

create table if not exists site_content (
  key        text primary key check (key ~ '^[a-z0-9_-]+\.[a-z0-9_-]+$'),
  data       jsonb not null default '{}'::jsonb,
  is_enabled boolean not null default true,
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table site_content enable row level security;

-- World-readable: the public pages render it. Editors and above may change it,
-- the same as the SEO manager.
drop policy if exists site_content_public_read on site_content;
create policy site_content_public_read on site_content for select using (true);

drop policy if exists site_content_editor_write on site_content;
create policy site_content_editor_write on site_content
  for all using (has_min_role('editor')) with check (has_min_role('editor'));


-- =====================================================================
-- 0028_final_link_urls_and_lowercase_slugs.sql
-- =====================================================================

-- 0028 — stored links point at final URLs; public slugs are lowercase
--
-- 1. Menu items, page section buttons, section items and the header CTA
--    setting can hold URLs that answer with a redirect: the paths moved by
--    next.config.ts (/listings, /categories, /services, /about-us, the
--    WordPress /listing-category/... paths, the merged service pages), a
--    trailing slash (Next.js 308s "/a/" to "/a"), and the sign-in-only listing
--    form /dashboard/listings/new, seeded as "Add your business" in 0013 and
--    as header.cta_url in 0021, which is a 307 to /login for every signed-out
--    visitor and crawler. Each is rewritten to the page that answers 200; the
--    listing form becomes /add-business, the public page that leads to it.
--    The site also rewrites these at read time (src/lib/legacy-redirects.ts),
--    so this only makes the stored data say what is rendered.
--
-- 2. Listing, category, city and blog post slugs are saved lowercase by the
--    app (slugify), but rows imported or edited by hand may carry capitals,
--    and audits flag those URLs. Each such slug is lowercased and a 301 from
--    the old path is stored in `redirects`, so old links keep working. A row is
--    left alone when its lowercase slug is already taken (another row in the
--    same table, or, for cities, any location level: see the
--    assert_location_slug_unique trigger in 0007), and when the slug has
--    characters a URL would percent-encode, since the stored redirect source
--    must match the encoded request path exactly.
--
-- Safe to re-run: every statement only touches rows that still need it.
--
-- Each step is one self-contained statement (no temp tables, no session-only
-- functions), so it gives the same result whether the script runs as one
-- transaction or the Supabase SQL Editor commits statement by statement.


-- ---------------------------------------------------------------------------
-- 1. Final URLs for stored links
-- ---------------------------------------------------------------------------

-- Mirrors LEGACY_REDIRECTS in src/lib/legacy-redirects.ts (and next.config.ts).
create or replace function public.m0028_final_url(u text) returns text
language plpgsql immutable as $$
declare
  path text;
  rest text;
begin
  if u is null or u !~ '^/' or u ~ '^//' then
    return u;
  end if;
  path := substring(u from '^[^?#]*');
  rest := substr(u, length(path) + 1);
  if length(path) > 1 then
    path := regexp_replace(path, '/+$', '');
    if path = '' then path := '/'; end if;
  end if;
  path := case
    when path ~* '^/listing-category/[^/]+$' then regexp_replace(path, '^/listing-category/', '/category/', 'i')
    when path ~* '^/listing-location/[^/]+$' then regexp_replace(path, '^/listing-location/', '/city/', 'i')
    when lower(path) = '/listing-top-filter' then '/business-directory'
    when lower(path) = '/listings' then '/business-directory'
    when lower(path) = '/categories' then '/business-categories'
    when lower(path) = '/services' then '/seo-services'
    when lower(path) in ('/submission', '/dashboard/listings/new') then '/add-business'
    when lower(path) = '/about-us' then '/about'
    when lower(path) = '/contact-us' then '/contact'
    when lower(path) in ('/seo-services/global-seo', '/seo-services/multilingual-seo')
      then '/seo-services/international-seo'
    when lower(path) = '/seo-services/seo-reseller' then '/seo-services/white-label-seo'
    when lower(path) = '/seo-services/bespoke-seo' then '/seo-services/custom-seo'
    when lower(path) = '/seo-services/seo-for-online-stores' then '/seo-services/ecommerce-seo'
    when lower(path) = '/seo-services/nationwide-seo' then '/seo-services/multi-location-seo'
    else path
  end;
  return path || rest;
end;
$$;

update menu_items
   set url = public.m0028_final_url(url)
 where not is_external
   and url is distinct from public.m0028_final_url(url);

update page_sections
   set cta_url = public.m0028_final_url(cta_url), updated_at = now()
 where cta_url is distinct from public.m0028_final_url(cta_url);

update section_items
   set url = public.m0028_final_url(url)
 where url is distinct from public.m0028_final_url(url);

update settings
   set value = to_jsonb(public.m0028_final_url(value #>> '{}'))
 where key in ('header.cta_url', 'header.login_url', 'header.register_url')
   and jsonb_typeof(value) = 'string'
   and value #>> '{}' is distinct from public.m0028_final_url(value #>> '{}');

drop function public.m0028_final_url(text);

-- ---------------------------------------------------------------------------
-- 2. Lowercase public slugs, with a 301 from each old path
-- ---------------------------------------------------------------------------
-- One statement per table. Every part of a statement reads the same snapshot,
-- so `r` (the rows to rename, taken before any change) drives the rename, the
-- repointing of stored redirects and menu links at the old path, and the new
-- 301 from the old path. For cities the clash check covers every location
-- level (location_slugs), matching the assert_location_slug_unique trigger.

with r as (
  select t.id, lower(t.slug) as new_slug,
         '/listing/' || t.slug as old_path, '/listing/' || lower(t.slug) as new_path
    from listings t
   where t.slug ~ '[A-Z]' and t.slug ~ '^[A-Za-z0-9._~-]+$'
     and not exists (select 1 from listings o where o.id <> t.id and lower(o.slug) = lower(t.slug))
),
renamed as (
  update listings t set slug = r.new_slug from r where t.id = r.id
),
repointed as (
  update redirects d set destination = r.new_path from r where d.destination = r.old_path
),
menus as (
  update menu_items m set url = r.new_path from r where m.url = r.old_path
)
insert into redirects (source, destination, status_code)
select old_path, new_path, 301 from r
on conflict (source) do nothing;

with r as (
  select t.id, lower(t.slug) as new_slug,
         '/category/' || t.slug as old_path, '/category/' || lower(t.slug) as new_path
    from categories t
   where t.slug ~ '[A-Z]' and t.slug ~ '^[A-Za-z0-9._~-]+$'
     and not exists (select 1 from categories o where o.id <> t.id and lower(o.slug) = lower(t.slug))
),
renamed as (
  update categories t set slug = r.new_slug from r where t.id = r.id
),
repointed as (
  update redirects d set destination = r.new_path from r where d.destination = r.old_path
),
menus as (
  update menu_items m set url = r.new_path from r where m.url = r.old_path
)
insert into redirects (source, destination, status_code)
select old_path, new_path, 301 from r
on conflict (source) do nothing;

with r as (
  select t.id, lower(t.slug) as new_slug,
         '/city/' || t.slug as old_path, '/city/' || lower(t.slug) as new_path
    from cities t
   where t.slug ~ '[A-Z]' and t.slug ~ '^[A-Za-z0-9._~-]+$'
     and not exists (select 1 from location_slugs o where o.id <> t.id and lower(o.slug) = lower(t.slug))
),
renamed as (
  update cities t set slug = r.new_slug from r where t.id = r.id
),
repointed as (
  update redirects d set destination = r.new_path from r where d.destination = r.old_path
),
menus as (
  update menu_items m set url = r.new_path from r where m.url = r.old_path
)
insert into redirects (source, destination, status_code)
select old_path, new_path, 301 from r
on conflict (source) do nothing;

with r as (
  select t.id, lower(t.slug) as new_slug,
         '/blog/' || t.slug as old_path, '/blog/' || lower(t.slug) as new_path
    from blog_posts t
   where t.slug ~ '[A-Z]' and t.slug ~ '^[A-Za-z0-9._~-]+$'
     and not exists (select 1 from blog_posts o where o.id <> t.id and lower(o.slug) = lower(t.slug))
),
renamed as (
  update blog_posts t set slug = r.new_slug from r where t.id = r.id
),
repointed as (
  update redirects d set destination = r.new_path from r where d.destination = r.old_path
),
menus as (
  update menu_items m set url = r.new_path from r where m.url = r.old_path
)
insert into redirects (source, destination, status_code)
select old_path, new_path, 301 from r
on conflict (source) do nothing;


-- =====================================================================
-- 0029_listing_notifications_and_live_status.sql
-- =====================================================================

-- 0029 — listing notifications, live status and resubmission
--
-- 1. listing_owner_contacts(ids): the sign-in email of each listing's owner,
--    for the "approved" and "not approved" emails. Emails live in auth.users,
--    which the app cannot read, so this SECURITY DEFINER function reads them
--    and returns rows only to moderators and above: anyone else gets nothing.
--
-- 2. Realtime on listings, so an owner's dashboard updates the moment a
--    moderator approves or rejects their listing. Realtime applies the same
--    RLS as a normal read: an owner receives changes to their own rows, the
--    public only to approved rows, which they can already read.
--
-- 3. An owner may resubmit a rejected listing: the owner update policy now
--    allows status rejected -> pending, and nothing else. Owners still can
--    never approve, verify or feature their own listing.
--
-- Safe to re-run: every statement replaces or checks before it adds.
-- Runs as-is in the Supabase SQL Editor.

-- 1 -------------------------------------------------------------------------

create or replace function public.listing_owner_contacts(p_ids uuid[])
returns table (listing_id uuid, email text, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, u.email::text, p.display_name
    from public.listings l
    join auth.users u on u.id = l.owner_user_id
    left join public.profiles p on p.id = l.owner_user_id
   where l.id = any(p_ids)
     and public.has_min_role('moderator'::public.user_role);
$$;

revoke execute on function public.listing_owner_contacts(uuid[]) from public, anon;
grant execute on function public.listing_owner_contacts(uuid[]) to authenticated;

-- 2 -------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'listings'
     ) then
    alter publication supabase_realtime add table public.listings;
  end if;
end $$;

-- 3 -------------------------------------------------------------------------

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
        and (select l.status from listings l where l.id = listings.id) = 'rejected'
      )
    )
    and verification = (select l.verification from listings l where l.id = listings.id)
    and is_featured  = (select l.is_featured  from listings l where l.id = listings.id)
  );


-- =====================================================================
-- 0030_listing_form_fields.sql
-- =====================================================================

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


-- PostgREST learns about the new columns at once.
notify pgrst, 'reload schema';


-- =====================================================================
-- 0031_more_locations.sql
-- =====================================================================

-- 0031 — more countries, states and cities
--
-- The listing form asks for a country, then a state, then a city. This adds the
-- places it offers and the site did not have: 32 countries, 140 states and
-- 225 cities. Nothing that exists is renamed, moved or removed.
--
-- Location slugs are unique across countries, states and cities (0007
-- trigger), so a second place with the same name carries its state, as in
-- portland-maine, and a state named like its city carries "-region" or
-- "-state". Existing places are matched by name inside their country or state, whatever
-- their slug.
--
-- Safe to re-run. "where not exists" rather than "on conflict", because the
-- slug trigger raises before an ON CONFLICT arbiter would be consulted.


insert into countries (slug, name, iso2, iso3, phone_code)
select c.slug, c.name, c.iso2, c.iso3, '+' || c.dial
  from (values
    ('argentina', 'Argentina', 'AR', 'ARG', '54'),
    ('austria', 'Austria', 'AT', 'AUT', '43'),
    ('brazil', 'Brazil', 'BR', 'BRA', '55'),
    ('china', 'China', 'CN', 'CHN', '86'),
    ('colombia', 'Colombia', 'CO', 'COL', '57'),
    ('czech-republic', 'Czech Republic', 'CZ', 'CZE', '420'),
    ('egypt', 'Egypt', 'EG', 'EGY', '20'),
    ('greece', 'Greece', 'GR', 'GRC', '30'),
    ('hong-kong', 'Hong Kong', 'HK', 'HKG', '852'),
    ('ireland', 'Ireland', 'IE', 'IRL', '353'),
    ('israel', 'Israel', 'IL', 'ISR', '972'),
    ('japan', 'Japan', 'JP', 'JPN', '81'),
    ('kenya', 'Kenya', 'KE', 'KEN', '254'),
    ('kuwait', 'Kuwait', 'KW', 'KWT', '965'),
    ('lithuania', 'Lithuania', 'LT', 'LTU', '370'),
    ('malaysia', 'Malaysia', 'MY', 'MYS', '60'),
    ('mexico', 'Mexico', 'MX', 'MEX', '52'),
    ('new-zealand', 'New Zealand', 'NZ', 'NZL', '64'),
    ('nigeria', 'Nigeria', 'NG', 'NGA', '234'),
    ('norway', 'Norway', 'NO', 'NOR', '47'),
    ('oman', 'Oman', 'OM', 'OMN', '968'),
    ('philippines', 'Philippines', 'PH', 'PHL', '63'),
    ('portugal', 'Portugal', 'PT', 'PRT', '351'),
    ('qatar', 'Qatar', 'QA', 'QAT', '974'),
    ('saudi-arabia', 'Saudi Arabia', 'SA', 'SAU', '966'),
    ('serbia', 'Serbia', 'RS', 'SRB', '381'),
    ('south-africa', 'South Africa', 'ZA', 'ZAF', '27'),
    ('south-korea', 'South Korea', 'KR', 'KOR', '82'),
    ('sweden', 'Sweden', 'SE', 'SWE', '46'),
    ('switzerland', 'Switzerland', 'CH', 'CHE', '41'),
    ('thailand', 'Thailand', 'TH', 'THA', '66'),
    ('turkey', 'Turkey', 'TR', 'TUR', '90')
  ) as c(slug, name, iso2, iso3, dial)
 where not exists (select 1 from location_slugs l where l.slug = c.slug)
   and not exists (select 1 from countries x where x.iso2 = c.iso2 or lower(x.name) = lower(c.name));

insert into regions (country_id, slug, name)
select c.id, r.slug, r.name
  from (values
    ('argentina', 'buenos-aires-region', 'Buenos Aires'),
    ('argentina', 'cordoba-region', 'Cordoba'),
    ('argentina', 'santa-fe', 'Santa Fe'),
    ('australia', 'victoria', 'Victoria'),
    ('australia', 'western-australia', 'Western Australia'),
    ('austria', 'salzburg-region', 'Salzburg'),
    ('austria', 'styria', 'Styria'),
    ('austria', 'vienna-region', 'Vienna'),
    ('bangladesh', 'chattogram', 'Chattogram'),
    ('bangladesh', 'khulna-region', 'Khulna'),
    ('belgium', 'brussels-region', 'Brussels'),
    ('brazil', 'amazonas', 'Amazonas'),
    ('brazil', 'bahia', 'Bahia'),
    ('brazil', 'ceara', 'Ceara'),
    ('brazil', 'federal-district', 'Federal District'),
    ('brazil', 'goias', 'Goias'),
    ('brazil', 'parana', 'Parana'),
    ('brazil', 'pernambuco', 'Pernambuco'),
    ('brazil', 'rio-de-janeiro-state', 'Rio de Janeiro'),
    ('brazil', 'rio-grande-do-norte', 'Rio Grande do Norte'),
    ('brazil', 'rio-grande-do-sul', 'Rio Grande do Sul'),
    ('brazil', 'santa-catarina', 'Santa Catarina'),
    ('brazil', 'sao-paulo-state', 'Sao Paulo'),
    ('canada', 'manitoba', 'Manitoba'),
    ('china', 'beijing-region', 'Beijing'),
    ('china', 'guangdong', 'Guangdong'),
    ('china', 'shanghai-region', 'Shanghai'),
    ('china', 'zhejiang', 'Zhejiang'),
    ('colombia', 'antioquia', 'Antioquia'),
    ('colombia', 'bogota-region', 'Bogota'),
    ('colombia', 'valle-del-cauca', 'Valle del Cauca'),
    ('czech-republic', 'moravian-silesian', 'Moravian-Silesian'),
    ('czech-republic', 'prague-region', 'Prague'),
    ('czech-republic', 'south-moravian', 'South Moravian'),
    ('denmark', 'copenhagen-region', 'Copenhagen'),
    ('egypt', 'alexandria-region', 'Alexandria'),
    ('egypt', 'cairo-region', 'Cairo'),
    ('egypt', 'giza-region', 'Giza'),
    ('france', 'lyon-region', 'Lyon'),
    ('france', 'paris-region', 'Paris'),
    ('germany', 'bavaria', 'Bavaria'),
    ('germany', 'berlin-state', 'Berlin'),
    ('germany', 'hamburg-state', 'Hamburg'),
    ('germany', 'hesse', 'Hesse'),
    ('germany', 'north-rhine-westphalia', 'North Rhine-Westphalia'),
    ('greece', 'attica', 'Attica'),
    ('greece', 'central-macedonia', 'Central Macedonia'),
    ('greece', 'crete', 'Crete'),
    ('hong-kong', 'hong-kong-region', 'Hong Kong'),
    ('india', 'andaman-and-nicobar-islands', 'Andaman and Nicobar Islands'),
    ('india', 'chhattisgarh', 'Chhattisgarh'),
    ('india', 'tamil-nadu', 'Tamil Nadu'),
    ('indonesia', 'east-java', 'East Java'),
    ('indonesia', 'west-java', 'West Java'),
    ('ireland', 'cork-region', 'Cork'),
    ('ireland', 'dublin-region', 'Dublin'),
    ('israel', 'haifa-district', 'Haifa District'),
    ('israel', 'jerusalem-district', 'Jerusalem District'),
    ('israel', 'tel-aviv-district', 'Tel Aviv District'),
    ('italy', 'milan-region', 'Milan'),
    ('italy', 'rome-region', 'Rome'),
    ('japan', 'kyoto-region', 'Kyoto'),
    ('japan', 'osaka-region', 'Osaka'),
    ('japan', 'tokyo-region', 'Tokyo'),
    ('kenya', 'kisumu-region', 'Kisumu'),
    ('kenya', 'mombasa-region', 'Mombasa'),
    ('kenya', 'nairobi-region', 'Nairobi'),
    ('kuwait', 'kuwait-city-region', 'Kuwait City'),
    ('lithuania', 'vilnius-county', 'Vilnius County'),
    ('malaysia', 'kuala-lumpur-region', 'Kuala Lumpur'),
    ('malaysia', 'penang-region', 'Penang'),
    ('mexico', 'jalisco', 'Jalisco'),
    ('mexico', 'mexico-city-state', 'Mexico City'),
    ('mexico', 'nuevo-leon', 'Nuevo Leon'),
    ('netherlands', 'north-brabant', 'North Brabant'),
    ('netherlands', 'south-holland', 'South Holland'),
    ('new-zealand', 'auckland-region', 'Auckland'),
    ('new-zealand', 'christchurch-region', 'Christchurch'),
    ('new-zealand', 'wellington-region', 'Wellington'),
    ('nigeria', 'federal-capital-territory', 'Federal Capital Territory'),
    ('nigeria', 'kano-state', 'Kano'),
    ('nigeria', 'lagos-state', 'Lagos'),
    ('norway', 'oslo-region', 'Oslo'),
    ('oman', 'dhofar', 'Dhofar'),
    ('oman', 'muscat-region', 'Muscat'),
    ('oman', 'north-al-batinah', 'North Al Batinah'),
    ('philippines', 'cebu-region', 'Cebu'),
    ('philippines', 'manila-region', 'Manila'),
    ('poland', 'lesser-poland', 'Lesser Poland'),
    ('portugal', 'braga-region', 'Braga'),
    ('portugal', 'lisbon-region', 'Lisbon'),
    ('portugal', 'porto-region', 'Porto'),
    ('qatar', 'doha-region', 'Doha'),
    ('russia', 'moscow-region', 'Moscow'),
    ('russia', 'saint-petersburg-region', 'Saint Petersburg'),
    ('russia', 'tatarstan', 'Tatarstan'),
    ('saudi-arabia', 'jeddah-region', 'Jeddah'),
    ('saudi-arabia', 'riyadh-region', 'Riyadh'),
    ('serbia', 'pirot-district', 'Pirot District'),
    ('south-africa', 'cape-town-region', 'Cape Town'),
    ('south-africa', 'durban-region', 'Durban'),
    ('south-africa', 'johannesburg-region', 'Johannesburg'),
    ('south-korea', 'busan-region', 'Busan'),
    ('south-korea', 'incheon-region', 'Incheon'),
    ('south-korea', 'seoul-region', 'Seoul'),
    ('sweden', 'stockholm-region', 'Stockholm'),
    ('switzerland', 'geneva-region', 'Geneva'),
    ('switzerland', 'zurich-region', 'Zurich'),
    ('thailand', 'bangkok-region', 'Bangkok'),
    ('thailand', 'chiang-mai-region', 'Chiang Mai'),
    ('thailand', 'phuket-region', 'Phuket'),
    ('turkey', 'ankara-region', 'Ankara'),
    ('turkey', 'istanbul-region', 'Istanbul'),
    ('turkey', 'izmir-region', 'Izmir'),
    ('united-states', 'alabama', 'Alabama'),
    ('united-states', 'alaska', 'Alaska'),
    ('united-states', 'arkansas', 'Arkansas'),
    ('united-states', 'connecticut', 'Connecticut'),
    ('united-states', 'iowa', 'Iowa'),
    ('united-states', 'kansas', 'Kansas'),
    ('united-states', 'kentucky', 'Kentucky'),
    ('united-states', 'maine', 'Maine'),
    ('united-states', 'michigan', 'Michigan'),
    ('united-states', 'minnesota', 'Minnesota'),
    ('united-states', 'mississippi', 'Mississippi'),
    ('united-states', 'missouri', 'Missouri'),
    ('united-states', 'montana', 'Montana'),
    ('united-states', 'nebraska', 'Nebraska'),
    ('united-states', 'new-hampshire', 'New Hampshire'),
    ('united-states', 'north-dakota', 'North Dakota'),
    ('united-states', 'oklahoma', 'Oklahoma'),
    ('united-states', 'rhode-island', 'Rhode Island'),
    ('united-states', 'south-dakota', 'South Dakota'),
    ('united-states', 'utah', 'Utah'),
    ('united-states', 'vermont', 'Vermont'),
    ('united-states', 'west-virginia', 'West Virginia'),
    ('united-states', 'wisconsin', 'Wisconsin'),
    ('united-states', 'wyoming', 'Wyoming'),
    ('vietnam', 'hanoi-region', 'Hanoi'),
    ('vietnam', 'ho-chi-minh-city-region', 'Ho Chi Minh City')
  ) as r(country_slug, slug, name)
  join countries c on c.slug = r.country_slug
 where not exists (select 1 from location_slugs l where l.slug = r.slug)
   and not exists (
     select 1 from regions x where x.country_id = c.id and lower(x.name) = lower(r.name));

insert into cities (region_id, slug, name)
select g.id, x.slug, x.name
  from (values
    ('united-kingdom', 'England', 'birmingham', 'Birmingham'),
    ('united-kingdom', 'England', 'bristol', 'Bristol'),
    ('united-kingdom', 'England', 'leeds', 'Leeds'),
    ('united-kingdom', 'England', 'liverpool', 'Liverpool'),
    ('united-kingdom', 'England', 'sheffield', 'Sheffield'),
    ('united-kingdom', 'Scotland', 'edinburgh', 'Edinburgh'),
    ('united-kingdom', 'Scotland', 'glasgow', 'Glasgow'),
    ('australia', 'Queensland', 'brisbane', 'Brisbane'),
    ('australia', 'Queensland', 'gold-coast', 'Gold Coast'),
    ('australia', 'Victoria', 'melbourne', 'Melbourne'),
    ('australia', 'Western Australia', 'perth', 'Perth'),
    ('bangladesh', 'Chattogram', 'chittagong', 'Chittagong'),
    ('bangladesh', 'Dhaka', 'dhaka', 'Dhaka'),
    ('bangladesh', 'Khulna', 'khulna', 'Khulna'),
    ('belgium', 'Brussels', 'brussels', 'Brussels'),
    ('canada', 'Alberta', 'edmonton', 'Edmonton'),
    ('canada', 'British Columbia', 'vancouver', 'Vancouver'),
    ('canada', 'Manitoba', 'winnipeg', 'Winnipeg'),
    ('canada', 'Ontario', 'aurora', 'Aurora'),
    ('canada', 'Ontario', 'hamilton', 'Hamilton'),
    ('canada', 'Ontario', 'ottawa', 'Ottawa'),
    ('canada', 'Ontario', 'vaughan', 'Vaughan'),
    ('denmark', 'Copenhagen', 'copenhagen', 'Copenhagen'),
    ('france', 'Lyon', 'lyon', 'Lyon'),
    ('france', 'Paris', 'paris', 'Paris'),
    ('germany', 'Baden-Württemberg', 'stuttgart', 'Stuttgart'),
    ('germany', 'Bavaria', 'munich', 'Munich'),
    ('germany', 'Berlin', 'berlin', 'Berlin'),
    ('germany', 'Hamburg', 'hamburg', 'Hamburg'),
    ('germany', 'Hesse', 'frankfurt', 'Frankfurt'),
    ('germany', 'North Rhine-Westphalia', 'cologne', 'Cologne'),
    ('germany', 'North Rhine-Westphalia', 'dusseldorf', 'Düsseldorf'),
    ('india', 'Andaman and Nicobar Islands', 'port-blair', 'Port Blair'),
    ('india', 'Chhattisgarh', 'raipur', 'Raipur'),
    ('india', 'Delhi', 'delhi-city', 'Delhi'),
    ('india', 'Gujarat', 'ankleshwar', 'Ankleshwar'),
    ('india', 'Maharashtra', 'pune', 'Pune'),
    ('india', 'Tamil Nadu', 'chennai', 'Chennai'),
    ('india', 'Tamil Nadu', 'madurai', 'Madurai'),
    ('india', 'West Bengal', 'bally', 'Bally'),
    ('indonesia', 'East Java', 'surabaya', 'Surabaya'),
    ('indonesia', 'West Java', 'bandung', 'Bandung'),
    ('italy', 'Milan', 'milan', 'Milan'),
    ('italy', 'Rome', 'rome', 'Rome'),
    ('netherlands', 'North Brabant', 'eindhoven', 'Eindhoven'),
    ('netherlands', 'South Holland', 'rotterdam', 'Rotterdam'),
    ('netherlands', 'South Holland', 'the-hague', 'The Hague'),
    ('netherlands', 'Utrecht', 'utrecht-city', 'Utrecht'),
    ('pakistan', 'Punjab', 'arifwala', 'Arifwala'),
    ('poland', 'Lesser Poland', 'krakow', 'Krakow'),
    ('poland', 'Pomeranian Voivodeship', 'gdansk', 'Gdansk'),
    ('russia', 'Moscow', 'moscow', 'Moscow'),
    ('russia', 'Saint Petersburg', 'saint-petersburg', 'Saint Petersburg'),
    ('russia', 'Tatarstan', 'kazan', 'Kazan'),
    ('spain', 'Catalonia', 'barcelona', 'Barcelona'),
    ('united-arab-emirates', 'Abu Dhabi', 'abu-dhabi', 'Abu Dhabi'),
    ('united-states', 'Alabama', 'birmingham-alabama', 'Birmingham'),
    ('united-states', 'Alabama', 'decatur', 'Decatur'),
    ('united-states', 'Alaska', 'anchorage', 'Anchorage'),
    ('united-states', 'Arkansas', 'little-rock', 'Little Rock'),
    ('united-states', 'California', 'arcadia', 'Arcadia'),
    ('united-states', 'California', 'carson', 'Carson'),
    ('united-states', 'California', 'fresno', 'Fresno'),
    ('united-states', 'California', 'huntington-beach', 'Huntington Beach'),
    ('united-states', 'California', 'sacramento', 'Sacramento'),
    ('united-states', 'California', 'san-bernardino', 'San Bernardino'),
    ('united-states', 'California', 'san-diego', 'San Diego'),
    ('united-states', 'California', 'san-jose', 'San Jose'),
    ('united-states', 'Colorado', 'colorado-springs', 'Colorado Springs'),
    ('united-states', 'Colorado', 'denver', 'Denver'),
    ('united-states', 'Connecticut', 'hartford', 'Hartford'),
    ('united-states', 'Delaware', 'wilmington', 'Wilmington'),
    ('united-states', 'Florida', 'boca-raton', 'Boca Raton'),
    ('united-states', 'Florida', 'jacksonville', 'Jacksonville'),
    ('united-states', 'Florida', 'tampa', 'Tampa'),
    ('united-states', 'Florida', 'wellington', 'Wellington'),
    ('united-states', 'Georgia', 'savannah', 'Savannah'),
    ('united-states', 'Georgia', 'tucker', 'Tucker'),
    ('united-states', 'Hawaii', 'honolulu', 'Honolulu'),
    ('united-states', 'Idaho', 'boise', 'Boise'),
    ('united-states', 'Illinois', 'highland-park', 'Highland Park'),
    ('united-states', 'Kansas', 'wichita', 'Wichita'),
    ('united-states', 'Kentucky', 'louisville', 'Louisville'),
    ('united-states', 'Maine', 'portland-maine', 'Portland'),
    ('united-states', 'Maryland', 'baltimore', 'Baltimore'),
    ('united-states', 'Massachusetts', 'south-easton', 'South Easton'),
    ('united-states', 'Michigan', 'detroit', 'Detroit'),
    ('united-states', 'Minnesota', 'minneapolis', 'Minneapolis'),
    ('united-states', 'Mississippi', 'jackson', 'Jackson'),
    ('united-states', 'Missouri', 'ellisville', 'Ellisville'),
    ('united-states', 'Missouri', 'kansas-city', 'Kansas City'),
    ('united-states', 'Missouri', 'st-louis', 'St. Louis'),
    ('united-states', 'Montana', 'billings', 'Billings'),
    ('united-states', 'Nebraska', 'omaha', 'Omaha'),
    ('united-states', 'New Hampshire', 'manchester-new-hampshire', 'Manchester'),
    ('united-states', 'New Jersey', 'newark', 'Newark'),
    ('united-states', 'New York', 'buffalo', 'Buffalo'),
    ('united-states', 'North Carolina', 'charlotte', 'Charlotte'),
    ('united-states', 'North Carolina', 'raleigh', 'Raleigh'),
    ('united-states', 'North Dakota', 'fargo', 'Fargo'),
    ('united-states', 'Ohio', 'cincinnati', 'Cincinnati'),
    ('united-states', 'Ohio', 'woodmere', 'Woodmere'),
    ('united-states', 'Oklahoma', 'oklahoma-city', 'Oklahoma City'),
    ('united-states', 'Pennsylvania', 'philadelphia-pennsylvania', 'Philadelphia'),
    ('united-states', 'Pennsylvania', 'pittsburgh', 'Pittsburgh'),
    ('united-states', 'Rhode Island', 'providence', 'Providence'),
    ('united-states', 'South Carolina', 'anderson', 'Anderson'),
    ('united-states', 'South Carolina', 'charleston', 'Charleston'),
    ('united-states', 'South Dakota', 'sioux-falls', 'Sioux Falls'),
    ('united-states', 'Tennessee', 'johnson-city', 'Johnson City'),
    ('united-states', 'Tennessee', 'memphis', 'Memphis'),
    ('united-states', 'Texas', 'lewisville', 'Lewisville'),
    ('united-states', 'Texas', 'san-antonio', 'San Antonio'),
    ('united-states', 'Utah', 'salt-lake-city', 'Salt Lake City'),
    ('united-states', 'Vermont', 'burlington', 'Burlington'),
    ('united-states', 'Virginia', 'richmond', 'Richmond'),
    ('united-states', 'Virginia', 'virginia-beach', 'Virginia Beach'),
    ('united-states', 'Washington', 'spokane', 'Spokane'),
    ('united-states', 'West Virginia', 'charleston-west-virginia', 'Charleston'),
    ('united-states', 'Wisconsin', 'milwaukee', 'Milwaukee'),
    ('united-states', 'Wyoming', 'cheyenne', 'Cheyenne'),
    ('united-states', 'Wyoming', 'sheridan', 'Sheridan'),
    ('vietnam', 'Đà Nẵng', 'da-nang-city', 'Da Nang'),
    ('vietnam', 'Hanoi', 'hanoi', 'Hanoi'),
    ('vietnam', 'Ho Chi Minh City', 'ho-chi-minh-city', 'Ho Chi Minh City'),
    ('argentina', 'Buenos Aires', 'buenos-aires', 'Buenos Aires'),
    ('argentina', 'Cordoba', 'cordoba', 'Cordoba'),
    ('argentina', 'Santa Fe', 'rosario', 'Rosario'),
    ('austria', 'Salzburg', 'salzburg', 'Salzburg'),
    ('austria', 'Styria', 'graz', 'Graz'),
    ('austria', 'Vienna', 'vienna', 'Vienna'),
    ('brazil', 'Amazonas', 'manaus', 'Manaus'),
    ('brazil', 'Bahia', 'salvador', 'Salvador'),
    ('brazil', 'Bahia', 'vitoria-da-conquista', 'Vitoria da Conquista'),
    ('brazil', 'Ceara', 'fortaleza', 'Fortaleza'),
    ('brazil', 'Federal District', 'brasilia', 'Brasilia'),
    ('brazil', 'Goias', 'goiania', 'Goiania'),
    ('brazil', 'Parana', 'cascavel', 'Cascavel'),
    ('brazil', 'Parana', 'curitiba', 'Curitiba'),
    ('brazil', 'Parana', 'foz-do-iguacu', 'Foz do Iguacu'),
    ('brazil', 'Pernambuco', 'recife', 'Recife'),
    ('brazil', 'Rio de Janeiro', 'rio-de-janeiro', 'Rio de Janeiro'),
    ('brazil', 'Rio de Janeiro', 'volta-redonda', 'Volta Redonda'),
    ('brazil', 'Rio Grande do Norte', 'natal', 'Natal'),
    ('brazil', 'Rio Grande do Sul', 'porto-alegre', 'Porto Alegre'),
    ('brazil', 'Santa Catarina', 'florianopolis', 'Florianopolis'),
    ('brazil', 'Sao Paulo', 'itaquaquecetuba', 'Itaquaquecetuba'),
    ('brazil', 'Sao Paulo', 'mogi-das-cruzes', 'Mogi das Cruzes'),
    ('brazil', 'Sao Paulo', 'piracicaba', 'Piracicaba'),
    ('brazil', 'Sao Paulo', 'ribeirao-preto', 'Ribeirao Preto'),
    ('brazil', 'Sao Paulo', 'sao-bernardo-do-campo', 'Sao Bernardo do Campo'),
    ('brazil', 'Sao Paulo', 'sao-jose-dos-campos', 'Sao Jose dos Campos'),
    ('brazil', 'Sao Paulo', 'sao-paulo', 'Sao Paulo'),
    ('china', 'Beijing', 'beijing', 'Beijing'),
    ('china', 'Guangdong', 'guangzhou', 'Guangzhou'),
    ('china', 'Guangdong', 'shenzhen', 'Shenzhen'),
    ('china', 'Guangdong', 'zhuhai', 'Zhuhai'),
    ('china', 'Shanghai', 'shanghai', 'Shanghai'),
    ('china', 'Zhejiang', 'jinhua', 'Jinhua'),
    ('china', 'Zhejiang', 'ningbo', 'Ningbo'),
    ('colombia', 'Antioquia', 'medellin', 'Medellin'),
    ('colombia', 'Bogota', 'bogota', 'Bogota'),
    ('colombia', 'Valle del Cauca', 'cali', 'Cali'),
    ('czech-republic', 'Moravian-Silesian', 'ostrava', 'Ostrava'),
    ('czech-republic', 'Prague', 'prague', 'Prague'),
    ('czech-republic', 'South Moravian', 'brno', 'Brno'),
    ('egypt', 'Alexandria', 'alexandria', 'Alexandria'),
    ('egypt', 'Cairo', 'cairo', 'Cairo'),
    ('egypt', 'Giza', 'giza', 'Giza'),
    ('greece', 'Attica', 'athens', 'Athens'),
    ('greece', 'Central Macedonia', 'thessaloniki', 'Thessaloniki'),
    ('greece', 'Crete', 'heraklion', 'Heraklion'),
    ('hong-kong', 'Hong Kong', 'hong-kong-city', 'Hong Kong'),
    ('ireland', 'Cork', 'cork', 'Cork'),
    ('ireland', 'Dublin', 'dublin', 'Dublin'),
    ('israel', 'Haifa District', 'haifa', 'Haifa'),
    ('israel', 'Jerusalem District', 'jerusalem', 'Jerusalem'),
    ('israel', 'Tel Aviv District', 'tel-aviv', 'Tel Aviv'),
    ('japan', 'Kyoto', 'kyoto', 'Kyoto'),
    ('japan', 'Osaka', 'osaka', 'Osaka'),
    ('japan', 'Tokyo', 'tokyo', 'Tokyo'),
    ('kenya', 'Kisumu', 'kisumu', 'Kisumu'),
    ('kenya', 'Mombasa', 'mombasa', 'Mombasa'),
    ('kenya', 'Nairobi', 'nairobi', 'Nairobi'),
    ('kuwait', 'Kuwait City', 'kuwait-city', 'Kuwait City'),
    ('lithuania', 'Vilnius County', 'vilnius', 'Vilnius'),
    ('malaysia', 'Kuala Lumpur', 'kuala-lumpur', 'Kuala Lumpur'),
    ('malaysia', 'Penang', 'penang', 'Penang'),
    ('mexico', 'Jalisco', 'guadalajara', 'Guadalajara'),
    ('mexico', 'Mexico City', 'mexico-city', 'Mexico City'),
    ('mexico', 'Nuevo Leon', 'monterrey', 'Monterrey'),
    ('new-zealand', 'Auckland', 'auckland', 'Auckland'),
    ('new-zealand', 'Christchurch', 'christchurch', 'Christchurch'),
    ('new-zealand', 'Wellington', 'wellington-city', 'Wellington'),
    ('nigeria', 'Federal Capital Territory', 'abuja', 'Abuja'),
    ('nigeria', 'Kano', 'kano', 'Kano'),
    ('nigeria', 'Lagos', 'lagos', 'Lagos'),
    ('norway', 'Oslo', 'oslo', 'Oslo'),
    ('oman', 'Dhofar', 'salalah', 'Salalah'),
    ('oman', 'Muscat', 'muscat', 'Muscat'),
    ('oman', 'North Al Batinah', 'sohar', 'Sohar'),
    ('philippines', 'Cebu', 'cebu', 'Cebu'),
    ('philippines', 'Manila', 'manila', 'Manila'),
    ('portugal', 'Braga', 'braga', 'Braga'),
    ('portugal', 'Lisbon', 'lisbon', 'Lisbon'),
    ('portugal', 'Porto', 'porto', 'Porto'),
    ('qatar', 'Doha', 'doha', 'Doha'),
    ('saudi-arabia', 'Jeddah', 'jeddah', 'Jeddah'),
    ('saudi-arabia', 'Riyadh', 'riyadh', 'Riyadh'),
    ('serbia', 'Pirot District', 'pirot', 'Pirot'),
    ('south-africa', 'Cape Town', 'cape-town', 'Cape Town'),
    ('south-africa', 'Durban', 'durban', 'Durban'),
    ('south-africa', 'Johannesburg', 'johannesburg', 'Johannesburg'),
    ('south-korea', 'Busan', 'busan', 'Busan'),
    ('south-korea', 'Incheon', 'incheon', 'Incheon'),
    ('south-korea', 'Seoul', 'seoul', 'Seoul'),
    ('sweden', 'Stockholm', 'stockholm', 'Stockholm'),
    ('switzerland', 'Geneva', 'geneva', 'Geneva'),
    ('switzerland', 'Zurich', 'zurich', 'Zurich'),
    ('thailand', 'Bangkok', 'bangkok', 'Bangkok'),
    ('thailand', 'Chiang Mai', 'chiang-mai', 'Chiang Mai'),
    ('thailand', 'Phuket', 'phuket', 'Phuket'),
    ('turkey', 'Ankara', 'ankara', 'Ankara'),
    ('turkey', 'Istanbul', 'istanbul', 'Istanbul'),
    ('turkey', 'Izmir', 'izmir', 'Izmir')
  ) as x(country_slug, region_name, slug, name)
  join countries c on c.slug = x.country_slug
  join regions g on g.country_id = c.id and lower(g.name) = lower(x.region_name)
 where not exists (select 1 from location_slugs l where l.slug = x.slug)
   and not exists (
     select 1 from cities y where y.region_id = g.id and lower(y.name) = lower(x.name));


-- =====================================================================
-- 0032_categories_and_amenities.sql
-- =====================================================================

-- 0032 — Sports & Fitness subcategories, "Other" in every category, amenities
--
-- The listing form needs a subcategory for every business and a list of
-- amenities to tick. Sports & Fitness was the one top-level category without
-- subcategories, and a business that fits none can now choose "Other".
-- All of it is ordinary content: admin can rename or delete any row.
--
-- Safe to re-run: a slug that exists is left exactly as it is.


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


-- =====================================================================
-- 0033_blog_editor.sql
-- =====================================================================

-- 0033 — blog editor
--
-- 1. blog_posts keeps the new editor's article in content (jsonb). body stays
--    as it is: a post whose content is empty is still shown from body, and the
--    old text is there if it is ever needed again.
--
-- 2. blog_authors: the author shown on the page. profiles are sign-in accounts
--    and closed to the public, so the public name, photo and bio live here.
--    blog_posts.author_id still records which account created the post.
--
-- 3. blog_related_posts (chosen by the editor) and blog_snippets (reusable
--    blocks).
--
-- 4. blog_uses_of_media(): which posts use an image.
--
-- Safe to re-run. Runs as-is in the Supabase SQL Editor.


create table if not exists blog_authors (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) between 1 and 120),
  role        text,
  bio         text,
  photo_id    uuid references media(id) on delete set null,
  profile_url text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists blog_related_posts (
  post_id         uuid not null references blog_posts(id) on delete cascade,
  related_post_id uuid not null references blog_posts(id) on delete cascade,
  sort_order      integer not null default 0,
  primary key (post_id, related_post_id),
  check (post_id <> related_post_id)
);

create index if not exists blog_related_posts_related_idx on blog_related_posts(related_post_id);

create table if not exists blog_snippets (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) between 1 and 120),
  content    jsonb not null,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table blog_posts
  add column if not exists content          jsonb,
  add column if not exists og_image_id      uuid references media(id) on delete set null,
  add column if not exists byline_author_id uuid references blog_authors(id) on delete set null,
  add column if not exists focus_keyword    text;

create index if not exists blog_posts_byline_author_idx on blog_posts(byline_author_id);

drop trigger if exists blog_authors_updated_touch on blog_authors;
create trigger blog_authors_updated_touch before update on blog_authors
  for each row execute function touch_updated_at();

drop trigger if exists blog_snippets_updated_touch on blog_snippets;
create trigger blog_snippets_updated_touch before update on blog_snippets
  for each row execute function touch_updated_at();

alter table blog_authors       enable row level security;
alter table blog_related_posts enable row level security;
alter table blog_snippets      enable row level security;

drop policy if exists blog_authors_public_read on blog_authors;
create policy blog_authors_public_read on blog_authors
  for select using (true);

drop policy if exists blog_authors_editor_write on blog_authors;
create policy blog_authors_editor_write on blog_authors
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

drop policy if exists blog_related_posts_read on blog_related_posts;
create policy blog_related_posts_read on blog_related_posts
  for select using (exists (
    select 1 from blog_posts b where b.id = post_id and (b.is_published or has_min_role('editor'))));

drop policy if exists blog_related_posts_write on blog_related_posts;
create policy blog_related_posts_write on blog_related_posts
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

drop policy if exists blog_snippets_editor_all on blog_snippets;
create policy blog_snippets_editor_all on blog_snippets
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

grant select on blog_authors, blog_related_posts to anon;
grant select, insert, update, delete on blog_authors, blog_related_posts, blog_snippets to authenticated;

-- Titles of the posts and names of the saved blocks that use an image, so the
-- media library can refuse to delete it. Runs with the caller's own rights.
create or replace function blog_uses_of_media(p_media uuid)
returns setof text
language sql
stable
security invoker
set search_path = ''
as $$
  select b.title from public.blog_posts b
   where b.cover_image_id = p_media
      or b.og_image_id = p_media
      or b.content::text like '%"' || p_media::text || '"%'
  union all
  select s.name from public.blog_snippets s
   where s.content::text like '%"' || p_media::text || '"%'
$$;

revoke all on function blog_uses_of_media(uuid) from public, anon;
grant execute on function blog_uses_of_media(uuid) to authenticated;


notify pgrst, 'reload schema';


-- =====================================================================
-- 0034_testimonials_and_site_reviews.sql
-- =====================================================================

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


notify pgrst, 'reload schema';


-- =====================================================================
-- 0035_blocked_email_domains.sql
-- =====================================================================

-- 0035 — email domains that listings may not use
--
-- Checking that a domain exists does not stop someone who registers their own
-- to send junk listings, so staff can block a domain by name. Only staff can
-- read the list; the listing form asks email_domain_blocked(), which answers
-- yes or no. A blocked domain covers its subdomains. Existing listings are not
-- touched.
--
-- Safe to re-run. Runs as-is in the Supabase SQL Editor.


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


notify pgrst, 'reload schema';


-- =====================================================================
-- 0036_site_review_settings.sql
-- =====================================================================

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


-- =====================================================================
-- 0037_country_code_russia.sql
-- =====================================================================

-- 0037 — the country code behind Russia's flag
--
-- The homepage draws each country's flag from countries.iso2. Russia was the
-- one country saved without a code. A code an admin has typed is kept.
--
-- Safe to re-run. Runs as-is in the Supabase SQL Editor.

update countries set iso2 = 'RU'
where slug = 'russia' and coalesce(trim(iso2), '') = '';


-- =====================================================================
-- 0038_redirects_and_404_log.sql
-- =====================================================================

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


-- =====================================================================
-- 0039_seo_texts.sql
-- =====================================================================

-- R38: SEO titles, descriptions, page copy and introductions, as agreed in the plan.
-- Written into the same tables the admin panel edits. Every change is guarded by
-- the old text: whatever an admin has changed since is left alone, and running
-- this twice changes nothing the second time.

-- ---------------------------------------------------------------------------
-- 1. Meta titles and descriptions (seo_meta). A route with no row still shows
--    the default in the code, which is the old text.
-- ---------------------------------------------------------------------------

create temporary table seo_fix (
  route text primary key, old_title text, new_title text, old_description text, new_description text
) on commit drop;

insert into seo_fix values
  ('/',
   'RankYouSite – Free Business Listing Site & SEO Services',
   'RankYouSite – Free Business Listing Site & SEO Agency',
   null,
   null),
  ('/business-directory',
   'Free World Business Directory by Category & City',
   'Free Business Directory by Category & City',
   null,
   null),
  ('/add-business',
   'Add Free Listing – Submit Your Free Business Listing',
   'Add Your Business for Free in Minutes',
   null,
   null),
  ('/business-categories',
   'Business Categories | Find Companies by Industry',
   'Business Categories: Companies by Industry',
   'Browse businesses by industry and category. Discover companies, services, and local providers in the directory.',
   'Browse business categories to find companies, services and local providers by industry, or add your business to the category that fits it best.'),
  ('/locations',
   'Business Directory by Country & City',
   'Businesses by Location: Country & City',
   'Find businesses by country and city, or list your company to improve online visibility and reach customers worldwide.',
   'Find businesses by location: browse by country and city, or list your company so customers nearby can find it.'),
  ('/digital-marketing',
   'Digital Marketing & SEO Services for Small Businesses',
   'Digital Marketing Services for Small Business',
   null,
   null),
  ('/web-development-services',
   'Web Development Services | Fast, SEO-Ready Websites',
   'Web Development Services | SEO-Ready Websites',
   'Custom websites built in React, Next.js and WordPress by an SEO agency: fast, mobile-friendly and SEO-ready from launch, plus ecommerce, redesigns and care.',
   'Web development services in React, Next.js and WordPress from an SEO agency: fast, mobile-friendly, SEO-ready sites, plus ecommerce, redesigns and care.'),
  ('/seo-audit',
   'SEO Audit | Find & Fix Website SEO Issues',
   'Free SEO Audit Tools to Check Your Website',
   'Check technical, on-page, content, internal linking, and authority issues with a practical SEO audit built for growth.',
   'Run a free SEO audit with our browser tools: check speed, mobile, meta tags, keywords and schema, or ask our team for a full audit of your website.'),
  ('/blog',
   'Business, SEO & Digital Marketing Blog',
   'SEO Blog: Guides for Local Business Growth',
   'A business directory, SEO and digital marketing blog: practical guides on listings, local visibility, rankings and growing your business online.',
   'An SEO blog for business owners: practical guides on business listings, local visibility, rankings and digital marketing from the RankYouSite team.'),
  ('/about',
   'About | Free Business Directory & SEO Agency',
   'About RankYouSite | Free Listings & SEO Agency',
   null,
   null),
  ('/contact',
   'Contact Us | SEO Services & Business Listings',
   'Contact RankYouSite | Listings, SEO & Support',
   'Contact us about SEO services, digital marketing, business listings, listing corrections and partnerships. Send a message and we will get back to you.',
   'Contact RankYouSite about SEO, digital marketing, business listings, corrections or partnerships. Send a message and we will get back to you.'),
  ('/blog/business-directory',
   'Business Directory Guides | Listings & Local Visibility',
   'Business Listing Guides for Local Visibility',
   'Guides to business directories: how business listings and citations help customers find you, and how to get your business found online.',
   'Business listing guides: how directories and citations help customers find you, and how to get your business found online.'),
  ('/free-tools/keyword-density-checker',
   'Free Keyword Density Checker — Top Phrases & Density',
   'Free Keyword Density Checker & Top Phrases',
   'Paste text or HTML to see word count, top one-, two- and three-word phrases and keyword density. Runs in your browser, free, no signup.',
   'Free keyword density checker: paste text or HTML to see word count, top one-, two- and three-word phrases and density. Runs in your browser, no signup.'),
  ('/free-tools/meta-tag-generator',
   'Meta Tag Generator & Google SERP Preview (Free)',
   'Free Meta Tag Generator & Google Preview',
   'Write SEO titles and meta descriptions with a live Google preview, pixel-width counters and ready-to-paste meta, Open Graph and Twitter tags.',
   'Free meta tag generator with a live Google preview, pixel-width counters and ready-to-paste meta, Open Graph and Twitter tags. No signup.'),
  ('/free-tools/mobile-friendly-test',
   'Mobile Friendly Test — Free Mobile Site Test Tool',
   'Free Mobile-Friendly Test for Any Website',
   'Is your website mobile-friendly? Check the viewport, font sizes, tap targets, content width and mobile Core Web Vitals, with a phone screenshot. Free, no signup.',
   'Free mobile-friendly test: check the viewport, font sizes, tap targets, content width and mobile Core Web Vitals, with a phone screenshot. No signup.'),
  ('/free-tools/robots-txt-generator',
   'Free Robots.txt Generator — Control Google & AI Bots',
   'Free Robots.txt Generator for Google & AI Bots',
   'Build a valid robots.txt in seconds. Block admin pages, add sitemaps, and choose which search engines and AI bots like GPTBot or ClaudeBot can crawl.',
   'Free robots.txt generator: block admin pages, add sitemaps and choose which search engines and AI bots, such as GPTBot or ClaudeBot, can crawl.'),
  ('/free-tools/schema-markup-generator',
   'Free Schema Markup Generator — JSON-LD for 8 Types',
   'Free Schema Markup Generator (JSON-LD)',
   'Generate valid JSON-LD schema for LocalBusiness, Organization, Article, Product, FAQ, HowTo, Event and Breadcrumbs. Live validation, copy or download. Free.',
   'Free schema markup generator: valid JSON-LD for LocalBusiness, Organization, Article, Product, FAQ, HowTo, Event and Breadcrumbs, with live validation.'),
  ('/free-tools/website-speed-test',
   'Free Website Speed Test — Core Web Vitals & Lighthouse',
   'Free Website Speed Test & Core Web Vitals',
   'Test any page’s speed on mobile and desktop. Get Lighthouse scores, Core Web Vitals (LCP, INP, CLS), real-user data and a prioritised list of fixes. Free.',
   'Free website speed test for mobile and desktop: Lighthouse scores, Core Web Vitals (LCP, INP, CLS), real-user data and a prioritised list of fixes.'),
  ('/seo-services/content-marketing',
   'Content Marketing Services | Content That Ranks & Converts',
   'Content Marketing Services That Earn Traffic',
   null,
   null),
  ('/seo-services/ecommerce-seo',
   'Ecommerce SEO Services | Category, Product, Feeds',
   'Ecommerce SEO Services for Online Stores',
   null,
   null),
  ('/seo-services/home-services-seo',
   'Home Services SEO | Fencing, Landscaping & Restoration',
   'Home Services SEO for Local Trades',
   null,
   null),
  ('/seo-services/international-seo',
   'International SEO Services | Hreflang & Global Setup',
   'International SEO Services & Hreflang Setup',
   null,
   null),
  ('/seo-services/multi-location-seo',
   'Multi-Location SEO | SEO for Brands With Many Branches',
   'Multi-Location SEO for Brands With Branches',
   'Multi-location SEO for brands with many branches or service areas: location pages at scale, consistent listings and reporting for each location and the whole brand.',
   'Multi-location SEO for brands with many branches or service areas: location pages at scale, consistent listings and reporting for every location.'),
  ('/seo-services/professional-firms-seo',
   'Professional Firms SEO | Build Expertise Online',
   'Professional Firms SEO That Shows Expertise',
   null,
   null),
  ('/seo-services/saas-seo',
   'SaaS SEO Services | Grow Trials and Demo Requests',
   'SaaS SEO Services for Trials and Demos',
   null,
   null),
  ('/seo-services/seo-migration',
   'SEO Migration Services | Keep Rankings After a Site Move',
   'SEO Migration Services to Protect Rankings',
   null,
   null),
  ('/seo-services/seo-penalty-removal',
   'SEO Penalty Removal Services | Google Penalty Recovery',
   'SEO Penalty Removal & Google Recovery',
   'Diagnose and recover from Google manual actions and algorithmic drops: backlink and content clean-up, reconsideration requests and prevention advice.',
   'SEO penalty removal for Google manual actions and algorithm drops: backlink and content clean-up, reconsideration requests and prevention advice.'),
  ('/seo-services/shopify-seo',
   'Shopify SEO Services | Grow Organic Store Sales',
   'Shopify SEO Services to Grow Store Sales',
   null,
   null),
  ('/seo-services/small-business-seo',
   'Small Business SEO Services | Practical Plans That Fit',
   'Small Business SEO Services With Simple Plans',
   'SEO for small businesses with limited time and budget: a short priority list covering your profile, key pages and reviews, so effort goes where it pays.',
   'Small business SEO for limited time and budget: a short priority list covering your profile, key pages and reviews, so effort goes where it pays.'),
  ('/seo-services/technical-seo',
   'Technical SEO Services | Fix & Grow Your Website',
   'Technical SEO Services | Fix Your Website',
   null,
   null),
  ('/seo-services/wordpress-seo',
   'WordPress SEO Services | Themes, Plugins, Speed',
   'WordPress SEO Services | Themes & Speed',
   null,
   null),
  ('/web-development-services/ecommerce-website-development',
   'Ecommerce Website Development | Shops Built to Sell',
   'Ecommerce Website Development That Sells',
   null,
   null),
  ('/web-development-services/nextjs-react-development',
   'Next.js Development Services | Fast React Websites',
   'Next.js Development Services for Fast Sites',
   null,
   null),
  ('/web-development-services/wordpress-development',
   'WordPress Development Services | Custom, Fast Sites',
   'WordPress Development Services | Fast Sites',
   null,
   null),
  ('/claim-business',
   null,
   null,
   'Claim your business listing to manage its details, photos and opening hours. Find your business, submit a claim, and our team verifies it before handing over control.',
   'Claim your business listing to manage its details, photos and opening hours. Find your business and submit a claim. Our team verifies it before handover.'),
  ('/free-tools/url-slug-generator',
   null,
   null,
   'Turn titles into clean, SEO-friendly URL slugs. Handles accents, apostrophes, Urdu and other scripts, stop words and length limits. Bulk mode included.',
   'Free URL slug generator: turn titles into clean, SEO-friendly slugs. Handles accents, apostrophes, Urdu and other scripts, stop words and whole lists.'),
  ('/seo-services/aeo-services',
   null,
   null,
   'Answer engine optimization shapes pages to win featured snippets, People Also Ask boxes and direct answers, backed by clean structured data and clear content.',
   'AEO services shape your pages to win featured snippets, People Also Ask boxes and direct answers, with clear content and clean structured data.'),
  ('/seo-services/geo-services',
   null,
   null,
   'Generative engine optimization improves how AI assistants and AI Overviews understand, mention and cite your brand, built on entity clarity and trusted sources.',
   'GEO services improve how AI assistants and AI Overviews understand, mention and cite your brand, through clear entities, strong pages and trusted sources.'),
  ('/seo-services/on-page-seo',
   null,
   null,
   'Build stronger pages with search intent research, keyword targeting, clear content structure, internal links, titles and meta descriptions that earn clicks.',
   'On-page SEO services: search intent research, keyword targeting, clear structure, internal links, and titles and descriptions that earn clicks.'),
  ('/seo-services/seo-for-dentists',
   null,
   null,
   'Dental SEO for practices of any size: treatment pages, emergency and new-patient searches, map visibility and reviews that fill the appointment book.',
   'SEO for dentists and dental practices: treatment pages, emergency and new-patient searches, map visibility and reviews that fill the appointment book.'),
  ('/seo-services/white-label-seo',
   null,
   null,
   'We do the SEO work under your agency’s brand, from audits to link building, and deliver unbranded reports so you keep the client and the relationship.',
   'White label SEO services under your agency’s brand, from audits to link building, with unbranded reports so you keep the client and the relationship.');

update seo_meta m
   set title = case when f.new_title is not null and coalesce(m.title, f.old_title) = f.old_title
                    then f.new_title else m.title end,
       description = case when f.new_description is not null
                            and coalesce(m.description, f.old_description) = f.old_description
                          then f.new_description else m.description end,
       updated_at = now()
  from seo_fix f
 where m.route = f.route
   and ((f.new_title is not null and coalesce(m.title, f.old_title) = f.old_title)
     or (f.new_description is not null
         and coalesce(m.description, f.old_description) = f.old_description));

insert into seo_meta (route, title, description)
select f.route, f.new_title, f.new_description
  from seo_fix f
 where not exists (select 1 from seo_meta m where m.route = f.route);

-- ---------------------------------------------------------------------------
-- 2. Page copy (site_content). A section nobody has edited has no row; it gets
--    one with only the changed fields, and the code fills in the others.
-- ---------------------------------------------------------------------------

create function pg_temp.seed_section(k text, d jsonb) returns void language sql as $$
  insert into site_content (key, data) values (k, d) on conflict (key) do nothing;
$$;

create function pg_temp.swap_text(k text, p text[], old_text text, new_text text)
returns void language sql as $$
  update site_content
     set data = jsonb_set(data, p, to_jsonb(replace(data #>> p, old_text, new_text))),
         updated_at = now()
   where key = k
     and strpos(coalesce(data #>> p, ''), old_text) > 0;
$$;

-- Homepage
select pg_temp.swap_text('home.hero', '{badge}',
  'Free Online Business Directory',
  'Free Business Listing Site');
select pg_temp.swap_text('home.hero', '{intro}',
  'Our free business directory covers Pakistan',
  'Our free business listing site covers Pakistan');
select pg_temp.swap_text('home.top_rated', '{eyebrow}',
  'Curated Recommendations',
  'On {brand} now');
select pg_temp.swap_text('home.top_rated', '{heading}',
  'Businesses with Customer Reviews',
  'New, Featured and Verified Businesses');
select pg_temp.swap_text('home.top_rated', '{intro}',
  'Find trusted local businesses reviewed by real customers in your city and in cities worldwide.',
  'See businesses that joined recently, along with featured and verified listings from cities worldwide.');
select pg_temp.swap_text('home.cities', '{intro}',
  'the USA, the UAE and Europe',
  'the USA, the UAE and India');
select pg_temp.swap_text('home.grow_visibility', '{intro}',
  'Check whether your business is already in the directory.',
  'You can [add free listing](/add-business) details in a few minutes. First, check whether your business is already in the directory.');

-- Directory pages

select pg_temp.swap_text('business_directory.faq', '{items,1,question}',
  'How do I add a free business listing?',
  'How do I add my business to this directory?');
select pg_temp.seed_section('business_directory.faq',
  '{"items": [{"question": "Is this business directory really free?", "answer": "Yes. Adding a standard business listing is free and stays free. A featured listing, which is shown first in category and city results, is an optional paid upgrade."}, {"question": "How do I add my business to this directory?", "answer": "Open the Add Business page, fill in your business name, category, city, contact details and a short description, then submit. Our team reviews the listing and publishes it once it is approved."}, {"question": "How long does it take for my listing to go live?", "answer": "Every listing is checked by a person before it is published, so it is not instant. Most listings are reviewed within a few working days."}, {"question": "Which countries can list a business?", "answer": "Businesses from any country can add a listing. The directory is organised by city, so customers can browse the businesses near them."}, {"question": "My business is already listed. How do I update it?", "answer": "Use the Claim Your Business page to request control of the listing. Once the claim is verified, you can edit the details, photos and opening hours yourself."}]}'::jsonb);

select pg_temp.swap_text('add_business.hero', '{intro}',
  'Get your business in front of new customers at no cost.',
  'Add your business for free and get it in front of new customers.');

select pg_temp.swap_text('business_categories.hero', '{intro}',
  'This business directory by category groups companies by the industry they work in.',
  'These business categories group companies by the industry they work in.');
select pg_temp.seed_section('business_categories.hero',
  '{"intro": "These business categories group companies by the industry they work in. Pick a category to see the businesses listed under it, or [list your business](/add-business) in the category that fits."}'::jsonb);

select pg_temp.swap_text('locations.hero', '{heading}',
  'Business directory by',
  'Find Businesses by');
select pg_temp.swap_text('locations.hero', '{highlight}',
  'location',
  'Location');
select pg_temp.swap_text('locations.hero', '{intro}',
  'Use this business directory by country and city to find companies near you or in the market you are researching. Choose a city',
  'Find businesses by location, near you or in the market you are researching. Choose a country and city');
select pg_temp.seed_section('locations.hero',
  '{"heading": "Find Businesses by", "highlight": "Location", "intro": "Find businesses by location, near you or in the market you are researching. Choose a country and city to see the businesses listed there."}'::jsonb);

-- SEO audit, blog and contact. The blog and contact headers used to come from
-- Admin → Pages; once a Content row exists, that one is shown.
select pg_temp.seed_section('seo_audit.hero',
  '{"heading_start": "Free", "heading_highlight": "SEO Audit Tools", "heading_end": "for Your Website"}'::jsonb);
select pg_temp.seed_section('blog.hero',
  '{"heading": "SEO Blog for Local Businesses", "intro": "An SEO blog with guides and news for local businesses and the people who use them."}'::jsonb);
select pg_temp.seed_section('contact.hero',
  '{"heading": "Contact", "heading_highlight": "{brand}", "heading_after": "", "intro": "Contact {brand} with questions, corrections or a listing request. Send us a message and we reply by email."}'::jsonb);
select pg_temp.seed_section('blog_clusters.business_directory',
  '{"name": "Business Listing Guides", "heading": "Business Listing Guides"}'::jsonb);

-- Free tools

select pg_temp.swap_text('tool_keyword_density.hero', '{intro}',
  'Paste an article or',
  'Use this keyword density checker on an article or');
select pg_temp.seed_section('tool_keyword_density.hero',
  '{"intro": "Use this keyword density checker on an article or a page’s HTML and instantly see which words and phrases it repeats most, how often your target keyword appears, and whether it is in the title and opening. Everything runs in your browser, so your content never leaves your device."}'::jsonb);

select pg_temp.swap_text('tool_meta_tags.hero', '{intro}',
  'See exactly how your page could look in Google before you publish.',
  'This meta tag generator shows how your page could look in Google before you publish.');
select pg_temp.seed_section('tool_meta_tags.hero',
  '{"intro": "This meta tag generator shows how your page could look in Google before you publish. Type a title and meta description to get a live desktop and mobile preview measured in pixels, a social share card, and clean meta, Open Graph and Twitter tags ready to paste."}'::jsonb);

select pg_temp.swap_text('tool_mobile_friendly.hero', '{intro}',
  'See how your page looks and performs on a smartphone.',
  'Run a mobile-friendly test to see how your page looks and performs on a smartphone.');
select pg_temp.seed_section('tool_mobile_friendly.hero',
  '{"intro": "Run a mobile-friendly test to see how your page looks and performs on a smartphone. We load it on an emulated phone with Google Lighthouse, show you a screenshot, and check the things that make or break a mobile visit: viewport, readable text, tap targets, content width, images and mobile speed."}'::jsonb);

select pg_temp.swap_text('tool_mobile_friendly.faq', '{items,2,question}',
  'What is the difference between lab data and field data?',
  'Why do the lab score and real-user data differ on mobile?');
select pg_temp.seed_section('tool_mobile_friendly.faq',
  '{"items": [{"question": "How is the mobile-friendly verdict decided?", "answer": "A page is marked mobile-friendly when it has a working responsive viewport tag and none of the critical layout checks (legible font sizes, tap targets and content width) fail. Speed results and image checks are shown as improvements to make, but they do not on their own make a page “not mobile-friendly”."}, {"question": "Why do some checks say “not reported”?", "answer": "Google keeps updating Lighthouse and has removed or renamed some mobile audits over time, such as font-size and tap-targets. If the version Google ran did not include a check, we show it as not reported rather than counting it against your page. Check those items by hand on a real phone."}, {"question": "Why do the lab score and real-user data differ on mobile?", "answer": "Lab data is a single simulated load on Google’s servers using an emulated phone and throttled network; it is consistent and good for debugging. Field data comes from real Chrome users over the past 28 days (the Chrome UX Report) and reflects their actual devices and connections. Google uses field data for rankings, so treat it as the final word and use lab data to diagnose problems."}, {"question": "Why do my results change between runs?", "answer": "Each run loads your page from scratch. Server response time, network conditions, ads and third-party scripts, and the load on Google’s test machines all vary, so speed metrics can move noticeably between runs. Layout checks like the viewport are stable. Run the test two or three times before drawing conclusions about speed."}, {"question": "My site looks fine on my phone. Why does it fail?", "answer": "Your phone is probably faster and on a better connection than the mid-range device Lighthouse emulates, and you may have the site cached. The test also checks things you might not notice, like small tap targets or a small amount of sideways scrolling. Try the page on an older Android phone over mobile data to see what many visitors see."}, {"question": "Does being mobile-friendly improve rankings?", "answer": "Google ranks the mobile version of your site, and page experience, including Core Web Vitals, is part of its ranking systems. Being mobile-friendly will not outrank better content on its own, but a poor mobile experience can hold good content back and drives visitors away before they contact you."}, {"question": "Is the URL I test saved anywhere?", "answer": "No. The test runs from your browser straight to Google’s PageSpeed Insights API; our servers do not see or store the URL or results. The last result is cached in your browser for 10 minutes so a refresh does not run the test again."}]}'::jsonb);

select pg_temp.swap_text('tool_schema_markup.hero', '{intro}',
  'Fill in a simple form and get clean JSON-LD structured data',
  'Fill in a simple form and this schema markup generator gives you clean JSON-LD structured data');
select pg_temp.seed_section('tool_schema_markup.hero',
  '{"intro": "Fill in a simple form and this schema markup generator gives you clean JSON-LD structured data for 8 common schema types, checked against Google''s required and recommended properties as you type. Everything runs in your browser."}'::jsonb);

select pg_temp.swap_text('tool_speed_test.hero', '{intro}',
  'Check how fast any web page loads on a phone or a desktop.',
  'Run a website speed test to see how fast any web page loads on a phone or a desktop.');
select pg_temp.seed_section('tool_speed_test.hero',
  '{"intro": "Run a website speed test to see how fast any web page loads on a phone or a desktop. You get Google Lighthouse scores for performance, accessibility, best practices and SEO, your Core Web Vitals from real Chrome users, and a ranked list of what to fix first."}'::jsonb);

-- Service pages

select pg_temp.swap_text('service.link-building', '{intro}',
  'follow a white hat link building approach:',
  'follow a white hat approach:');
select pg_temp.seed_section('service.link-building',
  '{"intro": "Link building is the practice of earning links from other websites to yours, because search engines treat relevant links as a sign of trust. Our SEO link building services follow a white hat approach: real outreach, useful content and relevant sites, with no paid schemes or link farms. Every link we pursue has a reason to exist."}'::jsonb);

select pg_temp.swap_text('service.seo-consulting', '{intro}',
  'provides SEO consultancy for',
  'provides SEO consulting for');

select pg_temp.swap_text('service.nextjs-react-development', '{intro}',
  'We use Next.js and React to build fast marketing sites',
  'Our Next.js development covers fast marketing sites');
select pg_temp.seed_section('service.nextjs-react-development',
  '{"intro": "Next.js is a React framework for building websites that render pages on the server, so they load quickly and search engines can read the full content. Our Next.js development covers fast marketing sites, headless CMS setups and custom web apps, with metadata, structured data and Core Web Vitals handled in every template rather than added afterwards."}'::jsonb);

-- ---------------------------------------------------------------------------
-- 3. Category and city introductions. The first two sentences are also the meta
--    description. Based only on the businesses listed on those pages.
-- ---------------------------------------------------------------------------

update categories t set description = v.new_text, updated_at = now()
  from (values
  ('quran-academies',
   '',
   'Find Quran academies for online one-to-one classes, Tajweed and recitation, for children and adults. Compare them and contact the academy directly. Listings are from Karachi, Lahore, Islamabad, Rawalpindi and Faisalabad, and some teach students worldwide online. For other courses, see [education and training](/category/education-training).'),
  ('recruitment-agencies',
   '',
   'Find recruitment agencies and job services for hiring staff or finding work. Compare the industries they cover, then contact them directly. Listings include executive search in Boston, flat-fee recruiting in Frisco, Texas, manpower consultancy in Mumbai, resort sales jobs in Hội An and government job updates for Pakistan. For other business support, see [professional services](/category/professional-services).'),
  ('chauffeur-services',
   'Find chauffeur, limousine and party bus services for airport transfers, weddings and events. Compare vehicles and areas covered, then book directly.',
   'Find chauffeur, limousine and party bus services for airport transfers, weddings and events. Compare vehicles and areas covered, then book directly. Listings include chauffeured cars and party buses in New York, limousines in Clifton, New Jersey, pre-booked cars in Chicago, and wedding and prom rides in Pittsburgh. For repairs, car hire and other vehicle services, see [automotive](/category/automotive).'),
  ('insurance',
   'Find insurance agencies, brokers and public adjusters for home, business and life cover. Compare services and contact them directly for a quote.',
   'Find insurance agencies, brokers and public adjusters for home, business and life cover. Compare services and contact them directly for a quote. Listings include life insurance in Los Angeles and Kauai, independent agencies in San Francisco and Elk Grove, and public adjusters for wind and hail claims in Crystal Lake. Check an agent’s licence with the local regulator before you buy. For other money matters, see [finance and banking](/category/finance-banking).'),
  ('business-consultants',
   'Find business consultants for market research, sourcing, funding support and workflow automation. Compare expertise and contact a consultant directly.',
   'Find business consultants for market research, sourcing, funding support and workflow automation. Compare expertise and contact a consultant directly. Listings include market research from Kochi, sourcing and contract manufacturing support in Auburn, funding options for startups in Vadodara and AI automation in West London. For hiring help, see [recruitment agencies](/category/recruitment-agencies).'),
  ('clothing',
   'Find clothing brands and stores for gymwear, activewear, streetwear and leather jackets. See what each brand sells, then shop or contact it directly.',
   'Find clothing brands and stores for gymwear, activewear, streetwear and leather jackets. See what each brand sells, then shop or contact it directly. Listings include gymwear from Sialkot and Ahmedabad, Pakistani dresses from Leicester and custom jackets from Houston. For furniture, gifts and other shops, see [retail and shopping](/category/retail-shopping).')
) as v(slug, old_text, new_text)
 where t.slug = v.slug and coalesce(t.description, '') = v.old_text;

update cities t set intro_copy = v.new_text, updated_at = now()
  from (values
  ('austin',
   '',
   'Find businesses in Austin: custom packaging suppliers, interior design, healthcare consulting and trading software. View contact details and reach them directly. The packaging suppliers make custom and printed boxes for other businesses. For suppliers in other cities, see [packaging](/category/packaging).'),
  ('dehradun',
   '',
   'Find businesses in Dehradun: a 24-hour café, trekking in Uttarakhand, defence exam coaching and online services. View contact details and reach them directly. The café is in Transport Nagar, and the coaching institute prepares students for the NDA and SSB. For trips in other places, see [tour operators](/category/tour-operators).'),
  ('islamabad-capital',
   '',
   'Find businesses in Islamabad: software, web design and marketing companies, online Quran classes, and books and toys for children. Contact them directly. You will also find government job updates for Pakistan. For more providers, see [software houses](/category/software-houses) and [digital marketing](/category/digital-marketing).'),
  ('jaipur',
   '',
   'Find businesses in Jaipur: AI and software companies, cloud hosting, a digital marketing course, homeopathy and wedding decor. Contact them directly. The wedding listing covers decor and production for destination weddings, and the homeopathy centre sees adults and children. For more developers, see [software houses](/category/software-houses).'),
  ('phoenix',
   '',
   'Find businesses in Phoenix: assisted living, in-home care for seniors, air duct and dryer vent cleaning, and art. Contact them directly. The care listings cover memory care and non-medical help at home in Phoenix and Scottsdale. For other providers, see [health and medical](/category/health-medical).'),
  ('lahore',
   'Find businesses in Lahore: software and web companies, caterers and event decorators, travel agencies, cafes and local shops. View contact details and reach them directly.',
   'Find businesses in Lahore: software and web companies, caterers, event decorators, travel agencies, cafes and local shops. Contact them directly.')
) as v(slug, old_text, new_text)
 where t.slug = v.slug and coalesce(t.intro_copy, '') = v.old_text;

-- ---------------------------------------------------------------------------
-- 4. Blog posts: shorter SEO titles, one description, and the link words.
-- ---------------------------------------------------------------------------

update blog_posts set seo_title = 'Free Business Listing Sites in Pakistan (2027)'
 where slug = 'free-business-listing-sites-in-pakistan'
   and seo_title = 'Free Business Listing Sites in Pakistan (2027 List)';

update blog_posts set seo_title = 'Free Business Listing Sites in the US (2027)'
 where slug = 'free-business-listing-sites'
   and seo_title = 'Best Free Business Listing Sites in the US (2027 List)';

update blog_posts
   set seo_description = 'Free business listing sites every US business should claim in 2027: Google, Bing, Apple Maps, Yelp, Nextdoor and more, with costs and setup steps.'
 where slug = 'free-business-listing-sites'
   and seo_description = 'The free business listing sites every US business should claim in 2027: Google, Bing, Apple Maps, Yelp, Nextdoor and more, with what each costs and how to set it up.';

update blog_posts set body = replace(body, '[add a free listing](/add-business) with', '[add free listing](/add-business) details with')
 where slug = 'free-business-listing-sites-in-pakistan'
   and strpos(body, '[add a free listing](/add-business) with') > 0;

update blog_posts set body = replace(body, '[add a free business listing](/add-business) in a few minutes', '[add free listing](/add-business) details in a few minutes')
 where slug = 'free-business-listing-sites'
   and strpos(body, '[add a free business listing](/add-business) in a few minutes') > 0;

drop table seo_fix;


-- =====================================================================
-- 0040_featured_first_limits_and_social.sql
-- =====================================================================

-- R22, R26 and R28: featured listings first, a limit on messages, functions and
-- a table closed to visitors, and social links shown only on a paid plan.
-- Re-runnable: create or replace, drop if exists, and guarded column setup.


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


-- PostgREST learns about the new column at once.
notify pgrst, 'reload schema';


-- =====================================================================
-- 0041_projects_and_footer.sql
-- =====================================================================

-- 0041 — completed projects, and the footer's data put in order
--
-- 1. projects: websites and SEO work we finished for clients, written by staff
--    and shown on /projects, the About page and the two service pages. The
--    first one goes in as a draft: it is public only when someone publishes it.
--
-- 2. Footer: "SEO Consulting" and the WhatsApp line stood in two places, the
--    sentence about Lahore was stored as an address, and two profile links were
--    missing or old. Each change is made only while the old value is still
--    there, so nothing an admin has changed since is lost.
--
-- Safe to re-run. Runs as-is in the Supabase SQL Editor.


create table if not exists projects (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name            text not null check (length(trim(name)) between 1 and 120),
  summary         text not null default '' check (length(summary) <= 300),
  client_name     text check (length(client_name) <= 120),
  website_url     text check (website_url ~* '^https?://'),
  cover_id        uuid references media(id) on delete set null,
  logo_id         uuid references media(id) on delete set null,
  -- Ids of media rows, in the order they are shown.
  gallery         uuid[] not null default '{}' check (cardinality(gallery) <= 12),
  client_text     text not null default '',
  need_text       text not null default '',
  web_line        text not null default '' check (length(web_line) <= 300),
  -- One point on each line.
  web_points      text not null default '',
  seo_line        text not null default '' check (length(seo_line) <= 300),
  seo_points      text not null default '',
  results         text not null default '',
  seo_title       text check (length(seo_title) <= 200),
  seo_description text check (length(seo_description) <= 400),
  on_web          boolean not null default false,
  on_seo          boolean not null default false,
  on_about        boolean not null default false,
  testimonial_id  uuid references testimonials(id) on delete set null,
  is_published    boolean not null default false,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists projects_shown_idx on projects(sort_order) where is_published;

drop trigger if exists projects_updated_touch on projects;
create trigger projects_updated_touch before update on projects
  for each row execute function touch_updated_at();

alter table projects enable row level security;

drop policy if exists projects_public_read on projects;
create policy projects_public_read on projects
  for select using (is_published or has_min_role('editor'));

drop policy if exists projects_editor_write on projects;
create policy projects_editor_write on projects
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

revoke all on projects from anon;
grant select on projects to anon;
grant select, insert, update, delete on projects to authenticated;

insert into projects (
  slug, name, summary, client_name, website_url, client_text, need_text,
  web_line, web_points, seo_line, seo_points, on_web, on_seo, on_about, sort_order)
values (
  'mr-medico',
  'Mr. Medico Learning Program',
  'An online book store and study guide for Pharm D students across Pakistan, planned, built and optimised by our team.',
  'Mr. Medico Learning Program',
  'https://www.mrmedicoedu.com/',
  'Mr. Medico Learning Program is a pharmacy education brand in Pakistan, founded in 2022 by Muneeb Ur Rehman. It publishes review books, notes and courses for Pharm D students.',
  'One website to sell books and courses, organise study material for all five Professional years, and be found on Google by Pharm D students.',
  'Book store, study guide, courses and customer accounts, built with Next.js.',
  E'An online book store with categories, search and sorting\nA Pharm D guide arranged by year and subject\nCourse pages, blog, community and collaboration pages\nCustomer accounts, cart and a dark theme\nA page for the Mr. Medico Android app',
  'Clear titles, clean addresses, a sitemap and schema, so students can find each book and subject on Google.',
  E'Own title and description on every main page\nClean addresses, such as /guide/third-professional/pathology\nXML sitemap, and canonical tags on inner pages\nOrganization, WebSite and breadcrumb schema\nUnfinished guide pages kept out of Google until they are ready',
  true, true, true, 10)
on conflict (slug) do nothing;

-- The footer. The new settings are added last, and mark this part as done.
do $$
declare
  v_links jsonb;
  v_quick jsonb;
begin
  if exists (select 1 from settings where key = 'contact.city') then
    return;
  end if;

  select data into v_quick from site_content where key = 'site.footer_quick_links';
  if v_quick is not null and jsonb_typeof(v_quick -> 'links') = 'array' then
    -- SEO Consulting stays in the services column.
    select coalesce(jsonb_agg(l order by n), '[]'::jsonb) into v_links
      from jsonb_array_elements(v_quick -> 'links') with ordinality as t(l, n)
     where l #>> '{link,href}' is distinct from '/seo-services/seo-consulting';
    if not exists (
      select 1 from site_content
       where key like 'site.footer%' and data -> 'links' @> '[{"link": {"href": "/pricing"}}]'
    ) then
      v_links := v_links || '[{"link": {"label": "Pricing", "href": "/pricing"}}]'::jsonb;
    end if;
    if not v_links @> '[{"link": {"href": "/projects"}}]' then
      v_links := v_links || '[{"link": {"label": "Our Projects", "href": "/projects"}}]'::jsonb;
    end if;
    update site_content
       set data = v_quick || jsonb_build_object('links', v_links, 'whatsapp_label', '')
     where key = 'site.footer_quick_links';
  end if;

  if exists (
    select 1 from settings
     where key = 'contact.address'
       and value = to_jsonb('Based in Lahore, Pakistan, serving clients worldwide.'::text)
  ) then
    insert into site_content (key, data, is_enabled)
    values ('site.footer',
            '{"no_address": "Based in Lahore, Pakistan, serving clients worldwide."}', true)
    on conflict (key) do update set data = site_content.data || excluded.data;
    update settings set value = to_jsonb(''::text) where key = 'contact.address';
  end if;

  update settings
     set value = to_jsonb('https://www.linkedin.com/in/naveed-ur-rehman-seo/'::text)
   where key = 'social.linkedin' and coalesce(value #>> '{}', '') = '';

  update site_content
     set data = jsonb_set(data, '{profile_url}',
                          to_jsonb('https://www.linkedin.com/in/naveed-ur-rehman-seo/'::text))
   where key = 'about.founder'
     and rtrim(data ->> 'profile_url', '/') = 'https://www.linkedin.com/in/naveedurrehman-seo';

  insert into settings (key, value, "group") values
    ('contact.city',    to_jsonb('Lahore'::text), 'contact'),
    ('contact.country', to_jsonb('PK'::text),     'contact');
end;
$$;


notify pgrst, 'reload schema';


-- =====================================================================
-- 0042_page_manager.sql
-- =====================================================================

-- 0042 — pages made in the admin, and the settings of the pages in the code
--
-- 1. custom_pages: whole pages written in Admin → Pages. A page can be made
--    inside another one, and its address is always built from that place, so
--    moving or renaming a page moves the pages inside it and leaves a redirect
--    at every old address in the same transaction.
-- 2. site_page_settings: what the page manager adds to a page that is part of
--    the code. No row means the page is exactly as the code makes it.
-- 3. custom_page_versions: earlier states of a page. The last ten are kept, and
--    a state marked is_original is never removed.
-- 4. page_previews: the unsaved page a person is looking at in the preview.
-- 5. keyword_ok: two pages that may share a keyword.
-- 6. menu_items.page_id: the header link of such a page.
--
-- Safe to re-run. Runs as-is in the Supabase SQL Editor.


-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists site_page_settings (
  route               text primary key check (route ~ '^/'),
  -- Its address, when it is no longer the route itself.
  path                text unique check (path ~ '^(/[a-z0-9]+(-[a-z0-9]+)*)+$'),
  short_name          text check (length(short_name) <= 60),
  layout              jsonb,
  short_answer        jsonb,
  links               jsonb not null default '[]',
  design              jsonb,
  hero_image_id       uuid references media(id) on delete set null,
  hero_phone_image_id uuid references media(id) on delete set null,
  hero_alt            text not null default '' check (length(hero_alt) <= 300),
  hero_place          text check (hero_place in ('none', 'behind', 'right', 'above')),
  hero_focus_x        smallint not null default 50 check (hero_focus_x between 0 and 100),
  hero_focus_y        smallint not null default 50 check (hero_focus_y between 0 and 100),
  hero_dark           smallint not null default 60 check (hero_dark between 0 and 90),
  focus_keyword       text check (length(focus_keyword) <= 100),
  other_keywords      text[] not null default '{}',
  first_hand          boolean not null default false,
  faq_schema          boolean not null default true,
  locked              boolean not null default false,
  deleted_at          timestamptz,
  redirect_to         text check (length(redirect_to) <= 1000),
  updated_by          uuid references profiles(id) on delete set null,
  updated_at          timestamptz not null default now(),
  -- A removed page always sends its visitors somewhere.
  check (deleted_at is null or redirect_to is not null)
);

create table if not exists custom_pages (
  id                  uuid primary key default gen_random_uuid(),
  -- The page's own part of the address; path is made from it and the parent.
  slug                text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  path                text not null unique check (length(path) <= 300),
  -- Inside a page made here, inside a page of the site, or neither: a main page.
  parent_id           uuid references custom_pages(id) on delete restrict,
  parent_path         text check (parent_path ~ '^/[a-z0-9]'),
  show_on_parent      boolean not null default true,
  title               text not null default '' check (length(title) <= 200),
  kind                text not null default 'page' check (kind in ('page', 'landing')),
  content             jsonb not null default '{"type":"doc","content":[]}',
  short_answer        jsonb,
  links               jsonb not null default '[]',
  focus_keyword       text check (length(focus_keyword) <= 100),
  other_keywords      text[] not null default '{}',
  first_hand          boolean not null default false,
  faq_schema          boolean not null default true,
  seo_title           text check (length(seo_title) <= 200),
  seo_description     text check (length(seo_description) <= 400),
  og_image_id         uuid references media(id) on delete set null,
  noindex             boolean not null default false,
  design              jsonb,
  header_place        text not null default 'none' check (header_place in ('none', 'own', 'parent', 'link')),
  header_label        text check (length(header_label) <= 60),
  -- The footer column it stands in, by the column's key in site_content.
  footer_place        text check (footer_place in
    ('footer_quick_links', 'footer_core_services', 'footer_ai_services', 'footer_extra')),
  hero_image_id       uuid references media(id) on delete set null,
  hero_phone_image_id uuid references media(id) on delete set null,
  hero_alt            text not null default '' check (length(hero_alt) <= 300),
  hero_place          text not null default 'none' check (hero_place in ('none', 'behind', 'right', 'above')),
  hero_focus_x        smallint not null default 50 check (hero_focus_x between 0 and 100),
  hero_focus_y        smallint not null default 50 check (hero_focus_y between 0 and 100),
  hero_dark           smallint not null default 60 check (hero_dark between 0 and 90),
  schema_type         text not null default 'WebPage'
    check (schema_type in ('WebPage', 'CollectionPage', 'Service', 'Article')),
  schema_custom       jsonb,
  redirect_to         text check (length(redirect_to) <= 1000),
  redirect_code       smallint not null default 301 check (redirect_code in (301, 302)),
  status              text not null default 'draft' check (status in ('draft', 'published')),
  published_at        timestamptz,
  created_by          uuid references profiles(id) on delete set null,
  updated_by          uuid references profiles(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (parent_id is null or parent_path is null),
  check (header_place <> 'parent' or parent_id is not null or parent_path is not null)
);

create index if not exists custom_pages_parent_idx on custom_pages(parent_id);
create index if not exists custom_pages_parent_path_idx on custom_pages(parent_path);

create table if not exists custom_page_versions (
  id          uuid primary key default gen_random_uuid(),
  page_id     uuid references custom_pages(id) on delete cascade,
  route       text,
  data        jsonb not null,
  is_original boolean not null default false,
  saved_by    uuid references profiles(id) on delete set null,
  saved_at    timestamptz not null default now(),
  check ((page_id is null) <> (route is null))
);
create index if not exists custom_page_versions_page_idx on custom_page_versions(page_id, saved_at desc);
create index if not exists custom_page_versions_route_idx on custom_page_versions(route, saved_at desc);
create unique index if not exists custom_page_versions_original_idx
  on custom_page_versions(route) where is_original;

create table if not exists page_previews (
  user_id    uuid not null references profiles(id) on delete cascade,
  -- A custom page's id, "new" for one not saved yet, or a route of the site.
  page_key   text not null check (length(page_key) <= 200),
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, page_key)
);

create table if not exists keyword_ok (
  page_a     text not null,
  page_b     text not null,
  keyword    text not null,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (page_a, page_b),
  check (page_a < page_b)
);

alter table menu_items add column if not exists page_id uuid references custom_pages(id) on delete cascade;
create unique index if not exists menu_items_page_idx on menu_items(menu_id, page_id) where page_id is not null;

-- ---------------------------------------------------------------------------
-- Addresses
-- ---------------------------------------------------------------------------

-- A page went from one address to another: the old one leads there, and so does
-- everything that led to the old one. The new address opens the page itself, so
-- a redirect standing on it goes.
create or replace function move_address(p_from text, p_to text)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if p_from is null or p_to is null or p_from = p_to then
    return;
  end if;
  delete from redirects where source = p_to;
  update redirects set destination = p_to where destination = p_from;
  insert into redirects (source, destination, status_code)
  values (p_from, p_to, 301)
  on conflict (source) do update set destination = excluded.destination, status_code = 301;
end;
$$;
revoke all on function move_address(text, text) from public, anon;
grant execute on function move_address(text, text) to authenticated;

create or replace function custom_pages_before()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_base   text;
  v_parent custom_pages%rowtype;
  v_up     uuid;
  v_depth  int := 0;
  v_live   int;
begin
  if tg_op = 'DELETE' then
    select count(*) into v_live from custom_pages where parent_id = old.id;
    if v_live > 0 then
      raise exception 'There are % page(s) inside this page. Move or delete them first.', v_live;
    end if;
    return old;
  end if;

  if new.parent_id is not null then
    -- A page cannot stand inside itself, however far down.
    v_up := new.parent_id;
    while v_up is not null loop
      if v_up = new.id then
        raise exception 'A page cannot be placed inside itself or inside one of its own pages.';
      end if;
      v_depth := v_depth + 1;
      if v_depth > 6 then
        raise exception 'Pages can be at most 6 levels deep.';
      end if;
      select parent_id into v_up from custom_pages where id = v_up;
    end loop;
    select * into v_parent from custom_pages where id = new.parent_id;
    if new.status = 'published' and v_parent.status <> 'published' then
      raise exception 'Publish the main page “%” first.', v_parent.title;
    end if;
    v_base := v_parent.path;
  elsif new.parent_path is not null then
    select coalesce(path, route) into v_base from site_page_settings where route = new.parent_path;
    v_base := coalesce(v_base, new.parent_path);
  end if;
  new.path := coalesce(v_base, '') || '/' || new.slug;

  if new.status = 'published' then
    if trim(new.title) = '' then
      raise exception 'Give the page a title before publishing it.';
    end if;
    new.published_at := coalesce(new.published_at, now());
  elsif tg_op = 'UPDATE' and old.status = 'published' then
    select count(*) into v_live from custom_pages where parent_id = new.id and status = 'published';
    if v_live > 0 then
      raise exception 'There are % live page(s) inside this page. Take them back to draft first.', v_live;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists custom_pages_place on custom_pages;
create trigger custom_pages_place before insert or update or delete on custom_pages
  for each row execute function custom_pages_before();

create or replace function custom_pages_moved()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.path is distinct from old.path then
    -- Nobody has seen the old address of a page that was never published.
    if old.published_at is not null then
      perform move_address(old.path, new.path);
    end if;
    update menu_items set url = new.path where page_id = new.id;
    -- Runs this trigger again for each page inside it, all the way down.
    update custom_pages set slug = slug where parent_id = new.id;
  end if;
  return null;
end;
$$;

drop trigger if exists custom_pages_move on custom_pages;
create trigger custom_pages_move after update on custom_pages
  for each row execute function custom_pages_moved();

create or replace function site_page_settings_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_old text;
  v_new text := coalesce(new.path, new.route);
begin
  if tg_op = 'INSERT' then
    if (new.path is not null or new.locked or new.deleted_at is not null or new.redirect_to is not null)
       and not has_min_role('admin') and auth.uid() is not null then
      raise exception 'Only an admin can lock, move or remove a page.';
    end if;
    v_old := new.route;
  else
    if (new.path, new.locked, new.deleted_at, new.redirect_to)
         is distinct from (old.path, old.locked, old.deleted_at, old.redirect_to)
       and not has_min_role('admin') and auth.uid() is not null then
      raise exception 'Only an admin can lock, move or remove a page.';
    end if;
    v_old := coalesce(old.path, old.route);
  end if;
  if v_old <> v_new then
    perform move_address(v_old, v_new);
    update custom_pages set slug = slug where parent_path = new.route;
  end if;
  return null;
end;
$$;

drop trigger if exists site_page_settings_change on site_page_settings;
create trigger site_page_settings_change after insert or update on site_page_settings
  for each row execute function site_page_settings_guard();

-- Ten earlier states of each page, and the original.
create or replace function custom_page_versions_trim()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  delete from custom_page_versions
   where id in (
     select id from custom_page_versions
      where not is_original
        and page_id is not distinct from new.page_id
        and route is not distinct from new.route
      order by saved_at desc
      offset 10);
  return null;
end;
$$;

drop trigger if exists custom_page_versions_keep on custom_page_versions;
create trigger custom_page_versions_keep after insert on custom_page_versions
  for each row execute function custom_page_versions_trim();

-- ---------------------------------------------------------------------------
-- Who may read and write
-- ---------------------------------------------------------------------------

alter table custom_pages enable row level security;
alter table site_page_settings enable row level security;
alter table custom_page_versions enable row level security;
alter table page_previews enable row level security;
alter table keyword_ok enable row level security;

drop policy if exists custom_pages_public_read on custom_pages;
create policy custom_pages_public_read on custom_pages
  for select using (status = 'published' or has_min_role('editor'));
drop policy if exists custom_pages_editor_write on custom_pages;
create policy custom_pages_editor_write on custom_pages
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

drop policy if exists site_page_settings_public_read on site_page_settings;
create policy site_page_settings_public_read on site_page_settings for select using (true);
drop policy if exists site_page_settings_editor_write on site_page_settings;
create policy site_page_settings_editor_write on site_page_settings
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

drop policy if exists custom_page_versions_editor on custom_page_versions;
create policy custom_page_versions_editor on custom_page_versions
  for select using (has_min_role('editor'));
drop policy if exists custom_page_versions_add on custom_page_versions;
create policy custom_page_versions_add on custom_page_versions
  for insert with check (has_min_role('editor'));
-- The trim above runs as the person saving; an original is out of its reach.
drop policy if exists custom_page_versions_trim on custom_page_versions;
create policy custom_page_versions_trim on custom_page_versions
  for delete using (has_min_role('editor') and not is_original);

drop policy if exists page_previews_own on page_previews;
create policy page_previews_own on page_previews
  for all using (user_id = auth.uid() and has_min_role('editor'))
  with check (user_id = auth.uid() and has_min_role('editor'));

drop policy if exists keyword_ok_editor on keyword_ok;
create policy keyword_ok_editor on keyword_ok
  for all using (has_min_role('editor')) with check (has_min_role('editor'));

-- The header link of a draft is not for visitors, not even in the data.
drop policy if exists menu_items_public_read on menu_items;
create policy menu_items_public_read on menu_items
  for select using (
    page_id is null
    or has_min_role('editor')
    or exists (select 1 from custom_pages p where p.id = page_id and p.status = 'published'));

revoke all on custom_pages, site_page_settings, custom_page_versions, page_previews, keyword_ok from anon;
grant select on custom_pages, site_page_settings to anon;
grant select, insert, update, delete on
  custom_pages, site_page_settings, custom_page_versions, page_previews, keyword_ok to authenticated;


notify pgrst, 'reload schema';


-- =====================================================================
-- 0043_page_guard_and_keyword_pair.sql
-- =====================================================================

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


-- =====================================================================
-- 0044_no_account_at_blocked_domain.sql
-- =====================================================================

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
