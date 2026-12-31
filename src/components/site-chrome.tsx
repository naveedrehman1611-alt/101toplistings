'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Public header, footer and floating buttons. The admin panel is a full-screen
 * app with its own sidebar, and the page preview draws its own, so they are left
 * out there, and on the pages whose own settings turn them off. Deciding on the
 * client keeps the root layout free of request data, so public pages stay static.
 */
export function SiteChrome({ children, hideOn = [] }: { children: ReactNode; hideOn?: string[] }) {
  const pathname = usePathname();
  if (/^\/(admin|page-preview)(\/|$)/.test(pathname) || hideOn.includes(pathname)) return null;
  return <>{children}</>;
}
