import 'server-only';
import { LIVE_TOOLS, TOOLS_BASE, toolHref } from './free-tools';
import { isRemoved, moved } from './moves';
import { POLICIES } from './policies';
import { SEO_ROUTES } from './seo';
import { SERVICE_PAGES } from './service-pages';
import { getMoves } from './site-settings';
import type { createClient } from './supabase-server';

export type PageChoices = { group: string; pages: { href: string; label: string }[] }[];

/** Every page of the site an admin may want to link to, by kind. */
export async function getPageChoices(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<PageChoices> {
  const [{ data: categories }, { data: projects }, { data: mine }, moves] = await Promise.all([
    supabase.from('categories').select('name, slug').order('name').limit(500),
    supabase.from('projects').select('name, slug').eq('is_published', true).order('sort_order'),
    supabase
      .from('custom_pages')
      .select('title, path')
      .eq('status', 'published')
      .is('redirect_to', null)
      .order('title'),
    getMoves(),
  ]);
  const now = (list: { href: string; label: string }[]) =>
    list
      .filter((p) => !isRemoved(p.href, moves))
      .map((p) => ({
        href: moved(p.href, moves),
        label: moves.names.get(p.href) ?? p.label,
      }));
  const services = SERVICE_PAGES.map((s) => ({ href: s.path, label: s.name }));
  const tools = LIVE_TOOLS.map((t) => ({ href: toolHref(t), label: t.name }));
  const policies = POLICIES.map((p) => ({ href: p.path as string, label: p.title as string }));
  const listed = new Set([...services, ...tools, ...policies].map((p) => p.href));
  const main = SEO_ROUTES.filter((r) => r.route !== '/search' && !listed.has(r.route)).map((r) => ({
    href: r.route as string,
    label: r.route === TOOLS_BASE ? 'Free SEO tools' : (r.label as string),
  }));
  return [
    {
      group: 'My pages',
      pages: (mine ?? []).map((p) => ({ href: p.path, label: p.title })),
    },
    { group: 'Main pages', pages: now(main) },
    { group: 'Services', pages: now(services) },
    { group: 'Free tools', pages: now(tools) },
    {
      group: 'Projects',
      pages: (projects ?? []).map((p) => ({ href: `/projects/${p.slug}`, label: p.name })),
    },
    {
      group: 'Categories',
      pages: (categories ?? []).map((c) => ({ href: `/category/${c.slug}`, label: c.name })),
    },
    { group: 'Policies', pages: now(policies) },
  ].filter((g) => g.pages.length > 0);
}
