'use client';

import { useState } from 'react';
import { bringBackSitePage } from '@/lib/site-page-actions';
import { toast } from '../toaster';

/** Puts a removed page back on the website. */
export function BringBack({ route, className }: { route: string; className: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className={className}
      onClick={async () => {
        setBusy(true);
        const r = await bringBackSitePage(route).catch(() => null);
        setBusy(false);
        if (r?.ok) toast(r.message);
        else toast(r?.error ?? 'It could not be brought back. Try again.', { tone: 'error' });
      }}
    >
      {busy ? 'Bringing it back…' : 'Bring back'}
    </button>
  );
}
