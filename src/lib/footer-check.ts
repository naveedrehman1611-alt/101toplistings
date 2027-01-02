import 'server-only';
import { sectionFor } from './content/registry';
import { readStoredSection } from './content/schema';
import { footerClash, type FooterColumn, type RedirectMap } from './footer-links';
import { FOOTER_COLUMNS } from './footer-parts';
import { FormError } from './form-data';
import { checkLink } from './link-rules';
import { POLICIES } from './policies';
import type { createClient } from './supabase-server';

type Db = Awaited<ReturnType<typeof createClient>>;
type Sections = Record<string, { data: Record<string, unknown>; visible: boolean }>;

/** The row of policy links under the columns, which the policy pages fill themselves. */
export const POLICY_ROW: FooterColumn = {
  id: 'policies',
  heading: 'the policy links',
  visible: true,
  links: POLICIES.map((p) => ({ label: p.title, href: p.path })),
};

export async function getRedirectMap(supabase: Db): Promise<RedirectMap> {
  const { data, error } = await supabase
    .from('redirects')
    .select('source, destination')
    .limit(1000);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((r) => [r.source, r.destination]));
}

function column(id: string, data: Record<string, unknown>, visible: boolean): FooterColumn {
  return {
    id,
    heading: String(data.heading ?? ''),
    visible,
    links: ((data.links ?? []) as { link: { label: string; href: string } }[]).map((l) => l.link),
  };
}

/**
 * Checks for the sections of every page's header and footer, before a save:
 * no page twice in the footer, and profile links that open.
 */
export async function checkSite(supabase: Db, next: Sections): Promise<void> {
  for (const [i, p] of ((next.profiles?.data.items ?? []) as { url: string }[]).entries()) {
    if (!p.url) throw new FormError(`Profile ${i + 1} has no address.`);
    const { url, isExternal } = checkLink(p.url, `The address of profile ${i + 1}`);
    if (!isExternal || !url.startsWith('https://')) {
      throw new FormError(`The address of profile ${i + 1} must start with https://.`);
    }
  }

  if (!FOOTER_COLUMNS.some((id) => id in next)) return;
  const [{ data, error }, redirects] = await Promise.all([
    supabase
      .from('site_content')
      .select('key, data, is_enabled')
      .in(
        'key',
        FOOTER_COLUMNS.map((id) => `site.${id}`),
      ),
    getRedirectMap(supabase),
  ]);
  if (error) throw error;
  const rows = new Map((data ?? []).map((r) => [r.key, r]));
  const before = FOOTER_COLUMNS.map((id) => {
    const row = rows.get(`site.${id}`);
    return column(
      id,
      readStoredSection(sectionFor('site', id)!, row?.data),
      row?.is_enabled ?? true,
    );
  });
  const after = before.map((c) => {
    const now = next[c.id];
    return now ? column(c.id, now.data, now.visible) : c;
  });
  const clash = footerClash([...before, POLICY_ROW], [...after, POLICY_ROW], redirects);
  if (clash) throw new FormError(clash);
}
