import 'server-only';
import type { SiteContent } from './content/pages/global';
import { LIVE_TOOLS, TOOLS_BASE, toolHref } from './free-tools';
import type { Moves } from './moves';
import { SERVICES_BASE, type NavFrame } from './nav-tree';
import { WEB_DEVELOPMENT_BASE, serviceNavItems } from './service-pages';

/** What the header (or the phone drawer) has besides the links in Admin → Menus. */
export const navFrame = (
  c: Pick<SiteContent, 'header' | 'services_menu'>,
  moves: Moves,
  phone = false,
): NavFrame => ({
  home: c.header.home_label,
  services: c.services_menu.label,
  tools: phone ? c.header.mobile_tools_label : 'Free SEO Tools',
  toolsBase: TOOLS_BASE,
  moves,
  held: {
    [SERVICES_BASE]: [WEB_DEVELOPMENT_BASE, ...serviceNavItems().map((s) => s.path)],
    [TOOLS_BASE]: LIVE_TOOLS.map(toolHref),
  },
});
