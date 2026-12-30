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
