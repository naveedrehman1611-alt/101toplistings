'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Icon } from '@/components/icon';
import { focusRing } from '@/components/mega-menu';
import { flatten, type NavItem } from '@/lib/nav-tree';
import { useMenu } from '@/lib/use-menu';

/** "/" matches only the home page; any other path also covers the pages below it. */
export function isActive(pathname: string, url: string): boolean {
  if (!url.startsWith('/') || url.startsWith('//') || /[?#]/.test(url)) return false;
  if (url === '/') return pathname === '/';
  const base = url.replace(/\/+$/, '');
  return pathname === base || pathname.startsWith(`${base}/`);
}

/** The page being read is this link, or one under it. */
export const holds = (pathname: string, item: NavItem): boolean =>
  isActive(pathname, item.url) || item.children.some((c) => holds(pathname, c));

/** On a page that is not published yet; visitors never get such a link. */
export function DraftPill() {
  return (
    <span className="rounded-full bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] leading-none font-bold tracking-wider text-[#92400E] uppercase">
      Draft
    </span>
  );
}

/** Links under a link, each level a step further in. */
export function SubLinks({
  items,
  onClick,
  className = '',
}: {
  items: NavItem[];
  onClick?: () => void;
  className?: string;
}) {
  const pathname = usePathname();
  return (
    <ul className={`flex flex-col gap-0.5 ${className}`}>
      {flatten(items).map(({ item, depth }, i) => (
        <li key={i} style={depth ? { paddingLeft: depth * 14 } : undefined}>
          <Link
            href={item.url}
            onClick={onClick}
            aria-current={pathname === item.url ? 'page' : undefined}
            className={`font-label-md text-label-md hover:bg-surface-container-low hover:text-primary-container flex items-center gap-2 rounded-lg px-3 py-2 transition-colors ${focusRing} ${
              pathname === item.url ? 'text-primary-container font-semibold' : 'text-on-surface'
            }`}
          >
            <span className="min-w-0 flex-1 wrap-break-word">{item.label}</span>
            {item.draft ? <DraftPill /> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The pages made in the admin, at the end of the Services or tools panel. */
export function MegaMenuPages({ items }: { items: NavItem[] }) {
  if (!items.length) return null;
  return (
    <div className="border-border-subtle border-t px-6 py-4">
      <ul className="grid grid-cols-4 gap-x-6 gap-y-0.5">
        {items.map((item, i) => (
          <li key={i} className="min-w-0">
            <SubLinks items={[item]} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A small panel under a header link. The panel is always in the page, so its
 * links are in the HTML; `invisible` keeps them out of the Tab order while shut.
 */
function Panel({
  id,
  open,
  end,
  children,
}: {
  id: string;
  open: boolean;
  end?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      className={`absolute top-full z-50 w-64 pt-3 transition-[opacity,translate,visibility] duration-150 ${
        end ? 'right-0' : 'left-0 -ml-3'
      } ${open ? 'visible translate-y-0 opacity-100' : 'invisible -translate-y-[6px] opacity-0'}`}
    >
      <div
        tabIndex={-1}
        className="bg-surface-card border-border-subtle max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-2xl border p-2 shadow-[0_12px_40px_rgba(0,0,0,0.12)] outline-none"
      >
        {children}
      </div>
    </div>
  );
}

/** Up and Down go from link to link; Down on the button opens the panel first. */
function useArrows(menu: ReturnType<typeof useMenu>) {
  const pending = useRef(false);
  return (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const root = event.currentTarget;
    const links = () => [
      ...(root.querySelector(`#${CSS.escape(menu.panelId)}`)?.querySelectorAll('a') ?? []),
    ];
    event.preventDefault();
    if (!menu.open) {
      if (pending.current) return;
      pending.current = true;
      menu.show();
      // The links can take focus once the panel is visible.
      setTimeout(() => {
        pending.current = false;
        links()[0]?.focus();
      }, 60);
      return;
    }
    const all = links();
    const at = all.indexOf(document.activeElement as HTMLAnchorElement);
    const next = event.key === 'ArrowDown' ? at + 1 : at - 1;
    all[(next + all.length) % all.length]?.focus();
  };
}

const linkClass = (active: boolean) =>
  active
    ? 'font-label-md text-label-md text-primary-container font-semibold'
    : 'font-label-md text-label-md text-on-surface-variant hover:text-on-surface';

/** One header link, with the links under it when there are any. */
export function NavLink({ item }: { item: NavItem }) {
  const pathname = usePathname();
  const active = holds(pathname, item);
  const link = (
    <Link
      href={item.url}
      aria-current={isActive(pathname, item.url) ? 'page' : undefined}
      className={`inline-flex items-center gap-1.5 rounded-sm whitespace-nowrap transition-colors ${focusRing} ${linkClass(active)}`}
    >
      {item.label}
      {item.draft ? <DraftPill /> : null}
    </Link>
  );
  return item.children.length ? <WithMenu item={item} link={link} /> : link;
}

function WithMenu({ item, link }: { item: NavItem; link: ReactNode }) {
  const menu = useMenu();
  const arrows = useArrows(menu);
  return (
    <div {...menu.rootProps} onKeyDown={arrows} className="relative flex items-center gap-0.5">
      {link}
      <button
        {...menu.triggerProps}
        aria-label={`Pages under ${item.label}`}
        className={`text-on-surface-variant hover:text-on-surface -mx-0.5 grid size-6 place-items-center rounded-sm ${focusRing}`}
      >
        <Icon
          name="expand_more"
          size={18}
          className={`transition-transform ${menu.open ? 'rotate-180' : ''}`}
        />
      </button>
      <Panel id={menu.panelId} open={menu.open}>
        <SubLinks items={item.children} onClick={menu.hide} />
      </Panel>
    </div>
  );
}

/** The links that did not fit in the header's one line. */
export function MoreMenu({ items, label }: { items: NavItem[]; label: string }) {
  const pathname = usePathname();
  const menu = useMenu();
  const arrows = useArrows(menu);
  return (
    <div {...menu.rootProps} onKeyDown={arrows} className="relative">
      <button
        {...menu.triggerProps}
        className={`inline-flex items-center gap-0.5 rounded-sm whitespace-nowrap transition-colors ${focusRing} ${linkClass(
          items.some((i) => holds(pathname, i)),
        )}`}
      >
        {label}
        <Icon
          name="expand_more"
          size={18}
          className={`transition-transform ${menu.open ? 'rotate-180' : ''}`}
        />
      </button>
      <Panel id={menu.panelId} open={menu.open} end>
        <SubLinks items={items} onClick={menu.hide} />
      </Panel>
    </div>
  );
}
