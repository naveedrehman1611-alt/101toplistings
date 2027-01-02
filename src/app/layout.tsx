import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { SiteFooter, SiteHeader } from '@/components/site-frame';
import { BackToTop } from '@/components/back-to-top';
import { CookieBanner } from '@/components/cookie-banner';
import { WhatsAppButton } from '@/components/whatsapp-button';
import { whatsappNumber } from '@/lib/whatsapp';
import { getSettings, settingText } from '@/lib/queries';
import { SITE_URL } from '@/lib/supabase';
import { SHARE_IMAGE, xHandle } from '@/lib/seo';
import { jsonLdHtml } from '@/lib/json-ld';
import { getPageContent } from '@/lib/content/get';
import { ErrorContentProvider } from '@/components/error-content';
import { SiteChrome } from '@/components/site-chrome';
import { FOUNDER_ID } from '@/lib/founder';
import { visiblePolicies } from '@/lib/policies';
import { identityLinks } from '@/lib/identity';
import { PagesInside, type InsideCards } from '@/components/pages-inside';
import { cardsInside } from '@/lib/page-tree';
import { moved } from '@/lib/moves';
import { sitePage } from '@/lib/site-pages';
import { getMoves, getSiteSettings } from '@/lib/site-settings';
import { getLivePages } from '@/lib/custom-pages';
import GoogleAnalytics from './google-analytics';

// Criterion 36: critical fonts preloaded.
const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
  preload: true,
});
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
  preload: true,
});

/** A SITE_URL without a scheme (e.g. "example.com") would make new URL throw on every page. */
function safeUrl(value: string): URL | undefined {
  try {
    return new URL(/^https?:\/\//.test(value) ? value : `https://${value}`);
  } catch {
    return undefined;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  const brand = settingText(s, 'brand.name', 'RankYouSite');
  const title = settingText(s, 'seo.default_title', brand);
  const description = settingText(s, 'seo.default_description', '');
  // The X account from Settings, for pages that set no twitter of their own
  // (pages that do get it from pageMetadata in src/lib/seo.ts).
  const handle = xHandle(settingText(s, 'social.x'));
  return {
    metadataBase: safeUrl(SITE_URL),
    title: { default: title, template: `%s | ${brand}` },
    description,
    // No images here: the root opengraph-image file fills og:image.
    openGraph: { title, description, siteName: brand, type: 'website', url: SITE_URL },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [SHARE_IMAGE],
      ...(handle ? { site: handle, creator: handle } : {}),
    },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Content reads go through the cached anon client, like settings and menus,
  // so every public route stays statically cacheable.
  const [settings, site, errors, policies, pages, changed, moves] = await Promise.all([
    getSettings(),
    getPageContent('site'),
    getPageContent('errors'),
    visiblePolicies(),
    getLivePages(),
    getSiteSettings(),
    getMoves(),
  ]);
  // Pages whose own settings in Admin → Pages leave the menu or the footer out.
  const without = (part: 'menu' | 'footer') => [
    ...pages.filter((p) => p.design?.[part] === false).map((p) => p.path),
    ...[...changed.values()]
      .filter((s) => s.design?.[part] === false && !s.deleted_at)
      .map((s) => moved(s.route, moves)),
  ];

  // The pages made inside each page of the website's own, as cards on it.
  const inside: InsideCards = {};
  for (const route of new Set(pages.flatMap((p) => p.parent_path ?? []))) {
    const cards = cardsInside({ route }, pages);
    if (cards.length) {
      const name = moves.names.get(route) ?? sitePage(route)?.name ?? '';
      inside[moved(route, moves)] = { name, cards };
    }
  }

  const brand = settingText(settings, 'brand.name', 'RankYouSite');
  const email = settingText(settings, 'contact.email');
  // Pages about us elsewhere; a person's own go to the founder, on the About page.
  const { company: sameAs } = identityLinks(settings, site.profiles);
  const phone = settingText(settings, 'contact.phone').trim();
  const whatsapp = whatsappNumber(settings);
  // The phone in Settings, else the WhatsApp number the site already shows.
  const telephone = phone || `+${whatsapp}`;
  // Where the business is based. contact.address is written for visitors, so it
  // stays out of the structured data; with city and country blank there is none.
  const city = settingText(settings, 'contact.city', 'Lahore').trim();
  const country = settingText(settings, 'contact.country', 'PK').trim();
  const postalAddress = {
    '@type': 'PostalAddress',
    ...(city ? { addressLocality: city } : {}),
    ...(country ? { addressCountry: country } : {}),
  };
  // The site's default meta description also describes the brand entity.
  const description = settingText(settings, 'seo.default_description').trim();

  // Site-wide Organization + WebSite schema. The logo is a square PNG (Google
  // wants at least 112px, in a raster format) so the brand can show in results;
  // the SearchAction lets Google offer a search box that lands on /search.
  const siteJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_URL}/#organization`,
        name: brand,
        url: SITE_URL,
        ...(description ? { description } : {}),
        logo: {
          '@type': 'ImageObject',
          url: `${SITE_URL}/logo-512.png`,
          width: 512,
          height: 512,
        },
        ...(email ? { email } : {}),
        telephone,
        contactPoint: {
          '@type': 'ContactPoint',
          contactType: 'customer support',
          telephone,
          ...(email ? { email } : {}),
        },
        ...(city || country ? { address: postalAddress } : {}),
        ...(sameAs.length ? { sameAs } : {}),
        founder: { '@id': FOUNDER_ID },
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        name: brand,
        ...(brand === 'RankYouSite' ? { alternateName: 'Rank You Site' } : {}),
        url: SITE_URL,
        inLanguage: 'en',
        publisher: { '@id': `${SITE_URL}/#organization` },
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${SITE_URL}/search?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };

  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable}`}>
      <body className="flex min-h-screen flex-col">
        <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(siteJsonLd)} />
        <a
          href="#main"
          className="focus:bg-brand-700 sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-lg focus:px-4 focus:py-2 focus:text-white"
        >
          Skip to content
        </a>
        <SiteChrome hideOn={without('menu')}>
          <SiteHeader />
        </SiteChrome>
        {/* tabIndex lets the skip link move keyboard focus here, not just scroll. */}
        <main id="main" tabIndex={-1} className="flex-1 outline-hidden">
          {/* error.tsx is a client component, so its copy reaches it through context. */}
          <ErrorContentProvider value={errors.error}>{children}</ErrorContentProvider>
          <PagesInside pages={inside} />
        </main>
        <SiteChrome hideOn={without('footer')}>
          <SiteFooter />
        </SiteChrome>
        <SiteChrome>
          <BackToTop />
          {site.whatsapp.visible ? (
            <WhatsAppButton content={site.whatsapp} number={whatsapp} />
          ) : null}
          <CookieBanner
            content={site.cookies}
            policy={policies.find((p) => p.id === 'cookie_policy')?.path}
          />
        </SiteChrome>
        <GoogleAnalytics />
      </body>
    </html>
  );
}
