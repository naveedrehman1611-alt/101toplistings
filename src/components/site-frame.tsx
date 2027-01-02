import { Footer, type FooterSocial } from '@/components/footer';
import { Header } from '@/components/header';
import { toolsWithCopy } from '@/components/tools/tool-page';
import { getPageContent } from '@/lib/content/get';
import type { FooterPlace } from '@/lib/custom-page';
import { getLivePages } from '@/lib/custom-pages';
import { siteNav, type MenuRow } from '@/lib/nav-tree';
import type { PageListItem } from '@/lib/page-tree';
import { visiblePolicies } from '@/lib/policies';
import { getProjects } from '@/lib/projects';
import { getMenu, getSettings, settingText } from '@/lib/queries';
import { serviceNavItems } from '@/lib/service-pages';
import { shownPages } from '@/lib/shown-pages';
import { navFrame } from '@/lib/site-nav';
import { TRUSTPILOT_KEY } from '@/lib/site-reviews';
import { getMoves } from '@/lib/site-settings';
import { whatsappNumber } from '@/lib/whatsapp';

/*
 * The website's header and footer with everything they show. The root layout
 * draws them for visitors; the page preview in the admin draws the same two,
 * with the pages and menu links that are not published yet.
 */

/** What the preview shows in place of the published menus and pages. */
export type FramePreview = { header: MenuRow[]; mobile: MenuRow[]; pages: PageListItem[] };

export async function SiteHeader({ preview }: { preview?: FramePreview }) {
  const [nav, mobileNav, pages, site, toolsHub, moves] = await Promise.all([
    preview?.header ?? getMenu('header', 'Primary'),
    preview?.mobile ?? getMenu('mobile', 'Mobile'),
    preview?.pages ?? getLivePages(),
    getPageContent('site'),
    getPageContent('free_tools'),
    getMoves(),
  ]);
  const drafts = Boolean(preview);
  return (
    <Header
      nav={siteNav(nav, pages, navFrame(site, moves), drafts)}
      mobileNav={siteNav(mobileNav, pages, navFrame(site, moves, true), drafts)}
      services={shownPages(serviceNavItems(), moves)}
      tools={toolsWithCopy(toolsHub, moves).filter((t) => t.visible)}
      content={{ header: site.header, services_menu: site.services_menu }}
    />
  );
}

export async function SiteFooter({ preview }: { preview?: FramePreview }) {
  const [settings, site, policies, projects, pages] = await Promise.all([
    getSettings(),
    getPageContent('site'),
    visiblePolicies(),
    getProjects(),
    preview?.pages ?? getLivePages(),
  ]);
  // Social profiles from Settings, so the footer links to them.
  const social: FooterSocial[] = (['facebook', 'instagram', 'linkedin', 'x', 'youtube'] as const)
    .map((network) => ({ network, href: settingText(settings, `social.${network}`).trim() }))
    .filter((s) => /^https?:\/\//.test(s.href));

  /** A column without links to removed pages, and with the pages that were put in it at its end. */
  const column = <T extends FooterPlace>(id: T) => {
    const added = pages
      .filter((p) => p.footer_place === id && !p.redirect_to)
      .map((p) => ({ link: { label: p.header_label || p.title, href: p.path } }));
    const c = site[id];
    return { ...c, links: [...c.links.filter((l) => !l.link.gone), ...added] };
  };

  return (
    <Footer
      brand={settingText(settings, 'brand.name', 'RankYouSite')}
      about={settingText(
        settings,
        'footer.about',
        'A business directory and SEO services for businesses worldwide. Connecting customers with trusted local businesses.',
      )}
      trustLine={settingText(settings, 'footer.trust_line').trim()}
      copyright={settingText(
        settings,
        'footer.copyright',
        settingText(settings, 'brand.name', 'RankYouSite'),
      )}
      email={settingText(settings, 'contact.email')}
      phone={settingText(settings, 'contact.phone').trim()}
      whatsapp={whatsappNumber(settings)}
      // Only a real stored address; without one the footer shows its no-address line.
      address={settingText(settings, 'contact.address').trim()}
      social={social}
      // Our Trustpilot page is set beside the website reviews, not with the social links.
      trustpilot={settingText(settings, TRUSTPILOT_KEY).trim()}
      policies={policies}
      hide={projects.length ? [] : ['/projects']}
      content={{
        footer: site.footer,
        footer_quick_links: column('footer_quick_links'),
        footer_core_services: column('footer_core_services'),
        footer_ai_services: column('footer_ai_services'),
        footer_extra: column('footer_extra'),
        profiles: site.profiles,
        cookies: site.cookies,
      }}
    />
  );
}
