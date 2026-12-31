'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/icon';
import { FitRow } from '@/components/fit-row';
import { DraftPill, MoreMenu, NavLink, SubLinks, holds, isActive } from '@/components/nav-menu';
import { SiteLogo } from '@/components/site-logo';
import { usePresence } from '@/lib/motion';
import { useSignedIn } from '@/lib/use-signed-in';
import { TOOLS_BASE, toolHref, toolsByCategory, type FreeTool } from '@/lib/free-tools';
import { NewPill, SoonPill, ToolsMegaMenu } from '@/components/tools/tools-mega-menu';
import { ServicesMegaMenu, isServicePath } from '@/components/services-mega-menu';
import { SERVICES_BASE, type NavItem } from '@/lib/nav-tree';
import type { ServiceNavItem } from '@/lib/service-pages';
import type { SiteContent } from '@/lib/content/pages/global';

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-container';

/** An admin link to the services hub becomes the Services menu, in its place. */
function isServicesLink(item: NavItem): boolean {
  return item.url.replace(/\/+$/, '') === SERVICES_BASE;
}

/** Likewise, an admin link to the tools hub becomes the Free SEO Tools menu. */
function isToolsLink(item: NavItem): boolean {
  return item.url.replace(/\/+$/, '') === TOOLS_BASE;
}

export function Header({
  nav,
  mobileNav,
  services,
  tools,
  content,
}: {
  /** The whole bar, Home and both big menus included (components/site-frame.tsx). */
  nav: NavItem[];
  mobileNav: NavItem[];
  services: ServiceNavItem[];
  /** The free tools with their edited card copy (Admin → Content), hidden cards left out. */
  tools: FreeTool[];
  content: Pick<SiteContent, 'header' | 'services_menu'>;
}) {
  const c = content.header;
  const toolCategories = toolsByCategory(tools);
  const servicesMenu = content.services_menu;
  const pathname = usePathname();
  // null while unknown: neither the login link nor the account icon shows yet.
  const signedIn = useSignedIn();
  const [open, setOpen] = useState(false);
  // Kept mounted through the 300ms fade out; the panel slides out in 180ms.
  const drawer = usePresence(open, 300);
  /** The drawer's sections that are open, by their address. */
  const [opened, setOpened] = useState<string[]>([]);
  const toggle = (id: string) =>
    setOpened((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  const toolsOpen = opened.includes(TOOLS_BASE);
  const servicesOpen = opened.includes(SERVICES_BASE);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  // While the drawer is open, focus starts on its close button and Escape
  // closes it; focus then goes back to the menu button.
  useEffect(() => {
    if (!open) return;
    const trigger = menuButton.current;
    closeButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      trigger?.focus();
    };
  }, [open]);

  const close = () => setOpen(false);
  // Login (or the account link) and Add Listing have their own buttons at the
  // foot of the drawer.
  const drawerItems = mobileNav.filter(
    (item) => item.url !== c.login.href && item.url !== c.add_listing.href,
  );

  // Drawer sections for the services and tools hubs, in the place of their link.
  const servicesSection = ({ label, children }: NavItem, key: string) => (
    <li key={key}>
      <button
        type="button"
        aria-expanded={servicesOpen}
        aria-controls="mobile-services"
        onClick={() => toggle(SERVICES_BASE)}
        className={`font-label-md text-label-md flex w-full items-center justify-between rounded-lg px-3 py-3 transition-colors ${focusRing} ${
          isServicePath(pathname, services)
            ? 'text-primary-container font-semibold'
            : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
        }`}
      >
        {label}
        <Icon
          name="expand_more"
          size={20}
          className={`transition-transform ${servicesOpen ? 'rotate-180' : ''}`}
        />
      </button>
      <div id="mobile-services" hidden={!servicesOpen} className="px-3 pb-2">
        <ul className="mt-1 flex flex-col">
          {services.map((service) => (
            <li key={service.slug}>
              <Link
                href={service.path}
                onClick={close}
                aria-current={pathname === service.path ? 'page' : undefined}
                className={`font-body-sm text-body-sm text-on-surface hover:bg-surface-container-low flex items-center gap-2 rounded-lg px-2 py-2 transition-colors ${focusRing}`}
              >
                <Icon name={service.icon} size={18} className="text-primary-container shrink-0" />
                <span className="min-w-0 flex-1">{service.name}</span>
              </Link>
            </li>
          ))}
        </ul>
        <SubLinks items={children} onClick={close} />
        <Link
          href={servicesMenu.view_all.href}
          onClick={close}
          className={`font-label-md text-label-md text-primary-container mt-1 inline-flex items-center gap-1 rounded-sm px-2 py-2 font-semibold ${focusRing}`}
        >
          {servicesMenu.view_all.label}
          <Icon name="north_east" size={16} />
        </Link>
      </div>
    </li>
  );

  const toolsSection = ({ label, children }: NavItem, key: string) => (
    <li key={key}>
      <button
        type="button"
        aria-expanded={toolsOpen}
        aria-controls="mobile-free-tools"
        onClick={() => toggle(TOOLS_BASE)}
        className={`font-label-md text-label-md flex w-full items-center justify-between rounded-lg px-3 py-3 transition-colors ${focusRing} ${
          isActive(pathname, TOOLS_BASE)
            ? 'text-primary-container font-semibold'
            : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
        }`}
      >
        {label}
        <Icon
          name="expand_more"
          size={20}
          className={`transition-transform ${toolsOpen ? 'rotate-180' : ''}`}
        />
      </button>
      <div id="mobile-free-tools" hidden={!toolsOpen} className="px-3 pb-2">
        {toolCategories.map((category) => (
          <div key={category.id} className="mt-3">
            <p className="font-label-sm text-label-sm text-secondary mb-1 tracking-wider uppercase">
              {category.label}
            </p>
            <ul className="flex flex-col">
              {category.tools.map((tool) => (
                <li key={tool.slug}>
                  {tool.status === 'live' ? (
                    <Link
                      href={toolHref(tool)}
                      onClick={close}
                      aria-current={pathname === toolHref(tool) ? 'page' : undefined}
                      className={`font-body-sm text-body-sm text-on-surface hover:bg-surface-container-low flex items-center gap-2 rounded-lg px-2 py-2 transition-colors ${focusRing}`}
                    >
                      <Icon
                        name={tool.icon}
                        size={18}
                        className="text-primary-container shrink-0"
                      />
                      <span className="min-w-0 flex-1">{tool.name}</span>
                      {tool.isNew ? <NewPill /> : null}
                    </Link>
                  ) : (
                    <span
                      aria-disabled="true"
                      className="font-body-sm text-body-sm text-secondary flex items-center gap-2 px-2 py-2 opacity-70"
                    >
                      <Icon name={tool.icon} size={18} className="shrink-0" />
                      <span className="min-w-0 flex-1">{tool.name}</span>
                      <SoonPill />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
        <SubLinks items={children} onClick={close} className="mt-2" />
        <Link
          href={c.mobile_tools_all.href}
          onClick={close}
          className={`font-label-md text-label-md text-primary-container mt-3 inline-flex items-center gap-1 rounded-sm px-2 py-2 font-semibold ${focusRing}`}
        >
          {c.mobile_tools_all.label}
          <Icon name="north_east" size={16} />
        </Link>
      </div>
    </li>
  );

  return (
    <>
      <header className="bg-surface-card/90 sticky top-0 z-40 shadow-[0_1px_8px_rgba(0,0,0,0.04)] backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-6 lg:px-12">
          <div className="flex h-20 items-center justify-between gap-3 sm:gap-6">
            <Link href="/" className={`flex min-w-0 shrink items-center rounded-xl ${focusRing}`}>
              <SiteLogo image={c.logo} eager className="h-9 w-auto sm:h-11 lg:h-10 xl:h-11" />
            </Link>

            {/* gap-4 until xl and gap-6 from xl. The links that do not fit beside the logo
                and the buttons go under "More". */}
            <FitRow
              label="Primary"
              className="hidden min-w-0 flex-1 items-center justify-center-safe gap-4 lg:flex xl:gap-6"
              items={nav.map((item, i) => ({
                key: item.id ?? `nav-${i}`,
                node: isServicesLink(item) ? (
                  <ServicesMegaMenu
                    services={services}
                    content={servicesMenu}
                    label={item.id ? item.label : undefined}
                    pages={item.children}
                  />
                ) : isToolsLink(item) ? (
                  <ToolsMegaMenu
                    label={item.id ? item.label : undefined}
                    tools={tools}
                    pages={item.children}
                  />
                ) : (
                  <NavLink item={item} />
                ),
              }))}
              more={(from) => <MoreMenu items={nav.slice(from)} label="More" />}
            />

            <div className="flex shrink-0 items-center gap-2 sm:gap-4">
              {/* Signed out only. Shortened to "Login" from lg to xl, where the nav and
                  tools menu need the room. */}
              {signedIn === false ? (
                <Link
                  href={c.login.href}
                  className={`font-label-md text-label-md text-on-surface-variant hover:text-on-surface hidden rounded-sm whitespace-nowrap transition-colors sm:inline-flex ${focusRing}`}
                >
                  {c.login.label}
                  {c.login_suffix ? (
                    <span className="lg:hidden xl:inline">&nbsp;{c.login_suffix}</span>
                  ) : null}
                </Link>
              ) : null}
              {/* Icon only below sm, so the bar fits a 360px screen. */}
              <Link
                href={c.add_listing.href}
                className={`bg-primary-container text-on-primary font-label-md text-label-md hover:bg-primary inline-flex size-10 items-center justify-center gap-2 rounded-lg shadow-xs transition-all hover:shadow-sm sm:size-auto sm:px-5 sm:py-2.5 ${focusRing}`}
              >
                <Icon name="add_circle" size={18} />
                <span className="sr-only sm:not-sr-only">{c.add_listing.label}</span>
              </Link>
              {/* Signed in only. */}
              {signedIn ? (
                <Link
                  href="/dashboard"
                  aria-label="Your account"
                  className={`bg-primary hidden h-8 w-8 shrink-0 items-center justify-center rounded-full sm:flex ${focusRing}`}
                >
                  <Icon name="person" size={18} className="text-on-primary" />
                </Link>
              ) : null}
              <button
                ref={menuButton}
                type="button"
                onClick={() => setOpen(true)}
                aria-label="Open menu"
                aria-expanded={open}
                className={`border-border-subtle text-on-surface hover:bg-surface-container-low grid size-10 place-items-center rounded-lg border transition-colors lg:hidden ${focusRing}`}
              >
                <Icon name="menu" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Outside <header> on purpose: its backdrop-filter would make it the
          containing block of this fixed overlay, clipping it to the bar. */}
      {drawer.mounted ? (
        <div
          className={`fixed inset-0 z-50 transition-opacity duration-300 ease-[cubic-bezier(0.25,0.1,0.35,1)] lg:hidden ${
            drawer.shown ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <button
            type="button"
            aria-label="Close menu"
            tabIndex={-1}
            className="bg-on-background/50 absolute inset-0 backdrop-blur-xs"
            onClick={close}
          />
          <nav
            aria-label="Mobile"
            className={`bg-surface-card absolute top-0 right-0 flex h-full w-80 max-w-[85vw] flex-col overflow-y-auto p-6 shadow-2xl transition-transform ease-[cubic-bezier(0.22,1,0.36,1)] ${
              drawer.shown ? 'translate-x-0 duration-[320ms]' : 'translate-x-full duration-[180ms]'
            }`}
          >
            <div className="mb-6 flex items-center justify-between gap-4">
              <SiteLogo image={c.logo} className="h-9 w-auto min-w-0" />
              <button
                ref={closeButton}
                type="button"
                onClick={close}
                aria-label="Close menu"
                className={`text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface grid size-10 shrink-0 place-items-center rounded-lg transition-colors ${focusRing}`}
              >
                <Icon name="close" />
              </button>
            </div>

            <ul className="flex flex-col gap-1">
              {drawerItems.map((item, i) => {
                const key = item.id ?? `nav-${i}`;
                if (isServicesLink(item)) return servicesSection(item, key);
                if (isToolsLink(item)) return toolsSection(item, key);
                const active = isActive(pathname, item.url);
                const expanded = opened.includes(key);
                return (
                  <li key={key}>
                    <div className="flex items-stretch gap-1">
                      <Link
                        href={item.url}
                        onClick={close}
                        aria-current={active ? 'page' : undefined}
                        className={`font-label-md text-label-md flex min-w-0 flex-1 items-center gap-2 rounded-lg px-3 py-3 transition-colors ${focusRing} ${
                          active
                            ? 'bg-surface-container-low text-primary-container font-semibold'
                            : holds(pathname, item)
                              ? 'text-primary-container font-semibold'
                              : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                        }`}
                      >
                        <span className="min-w-0 wrap-break-word">{item.label}</span>
                        {item.draft ? <DraftPill /> : null}
                      </Link>
                      {item.children.length ? (
                        <button
                          type="button"
                          aria-label={`Pages under ${item.label}`}
                          aria-expanded={expanded}
                          aria-controls={`mobile-${key}`}
                          onClick={() => toggle(key)}
                          className={`text-on-surface-variant hover:bg-surface-container-low grid w-11 shrink-0 place-items-center rounded-lg ${focusRing}`}
                        >
                          <Icon
                            name="expand_more"
                            size={20}
                            className={`transition-transform ${expanded ? 'rotate-180' : ''}`}
                          />
                        </button>
                      ) : null}
                    </div>
                    {item.children.length ? (
                      <div id={`mobile-${key}`} hidden={!expanded} className="pb-2 pl-3">
                        <SubLinks items={item.children} onClick={close} />
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>

            <div className="border-border-subtle mt-6 flex flex-col gap-3 border-t pt-6">
              {signedIn === null ? null : (
                <Link
                  href={signedIn ? '/dashboard' : c.login.href}
                  onClick={close}
                  className={`border-border-subtle text-on-surface font-label-md text-label-md hover:bg-surface-container-low inline-flex h-11 items-center justify-center gap-2 rounded-lg border transition-colors ${focusRing}`}
                >
                  {signedIn ? (
                    <>
                      <Icon name="person" size={18} />
                      {c.account_label}
                    </>
                  ) : (
                    c.mobile_login
                  )}
                </Link>
              )}
              <Link
                href={c.add_listing.href}
                onClick={close}
                className={`bg-primary-container text-on-primary font-label-md text-label-md hover:bg-primary inline-flex h-11 items-center justify-center gap-2 rounded-lg shadow-xs transition-all hover:shadow-sm ${focusRing}`}
              >
                <Icon name="add_circle" size={18} />
                {c.add_listing.label}
              </Link>
            </div>
          </nav>
        </div>
      ) : null}
    </>
  );
}
