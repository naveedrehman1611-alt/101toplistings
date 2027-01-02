'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PREVIEW_CHANGED } from '@/lib/site-edit';

/** Draws the page again when the editor around it has new changes to show. */
export function PreviewRefresh() {
  const router = useRouter();
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data !== PREVIEW_CHANGED) return;
      // Opened on the saved page; from the first change on it shows the changes.
      if (window.location.search) router.replace(window.location.pathname, { scroll: false });
      else router.refresh();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [router]);
  return null;
}
