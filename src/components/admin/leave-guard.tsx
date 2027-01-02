'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Dialog } from './dialog';
import { btn } from './kit';

/**
 * While there are unsaved changes, following a link asks first and closing the
 * tab triggers the browser's own warning. Returns the dialog to draw.
 */
export function useLeaveGuard(dirty: boolean, onLeave: () => void): ReactNode {
  const router = useRouter();
  const [leaveTo, setLeaveTo] = useState<string | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    // Capture phase, so the check runs before next/link navigates.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaveTo(url.pathname + url.search);
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty]);

  return leaveTo ? (
    <Dialog
      title="Discard unsaved changes?"
      body="You have edits on this page that haven’t been saved."
      onCancel={() => setLeaveTo(null)}
      footer={
        <>
          <button type="button" className={btn.secondary} onClick={() => setLeaveTo(null)}>
            Keep editing
          </button>
          <button
            type="button"
            autoFocus
            className={btn.danger}
            onClick={() => {
              const to = leaveTo;
              setLeaveTo(null);
              onLeave();
              router.push(to);
            }}
          >
            Discard changes
          </button>
        </>
      }
    />
  ) : null;
}
