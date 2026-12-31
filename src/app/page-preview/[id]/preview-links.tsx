'use client';

import { useEffect } from 'react';

/**
 * Links between the pages made in the admin lead to the preview of the other
 * page: it may be a draft, which has no address of its own yet. Links to the
 * rest of the website open the website.
 */
export function PreviewLinks({ pages }: { pages: Record<string, string> }) {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || e.button !== 0 || a.origin !== window.location.origin) return;
      const to = pages[a.pathname.replace(/(.)\/+$/, '$1')];
      if (to) {
        e.preventDefault();
        e.stopPropagation();
        window.location.assign(to);
      }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [pages]);
  return null;
}
