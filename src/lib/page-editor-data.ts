import 'server-only';
import type { ComponentProps } from 'react';
import type { PageBlockChoices } from '@/components/admin/blog-editor/nodes';
import type { BodyExtras } from '@/components/blog/post-body';
import type { Header } from '@/components/header';
import { toolsWithCopy } from '@/components/tools/tool-page';
import { requireRole, roleAtLeast } from './auth';
import type { Snippet } from './blog-editor-actions';
import { parseContent } from './blog-content';
import { postAuthor } from './blog-extras';
import { getPageContent } from './content/get';
import type { PageData, PageLink } from './custom-page';
import { FOOTER_PLACES } from './custom-page';
import type { OldAddress } from './custom-page-actions';
import {
  LIST_COLUMNS,
  PAGE_COLUMNS,
  businessChoices,
  pageFromRow,
  type PageRow,
} from './custom-pages';
import { moved } from './moves';
import type { MenuRow, NavFrame } from './nav-tree';
import { getPageChoices, type PageChoices } from './page-choices';
import { toListItem, type PageListItem, type SitePlace } from './page-tree';
import { getSettings, settingText } from './queries';
import { SERVICE_PAGES, serviceNavItems } from './service-pages';
import { shownPages } from './shown-pages';
import { getServicePrices } from './service-pricing';
import { navFrame } from './site-nav';
import { SITE_PAGES, canHoldPages } from './site-pages';
import { getMoves } from './site-settings';
import { SITE_URL } from './supabase';
import { createClient } from './supabase-server';

/** What the page editor needs besides the page: every page and menu link, drafts too. */

export type EditablePage = {
  id: string;
  path: string;
  status: 'draft' | 'published';
  updated_at: string;
  published_at: string | null;
  data: PageData;
};

/** An earlier state of a page, for the History box. */
export type PageVersion = { id: string; saved_at: string; by: string };

export type PageEditorOptions = {
  pages: (PageListItem & { links: PageLink[] })[];
  /** The visible links of the header and of the phone menu. */
  header: MenuRow[];
  mobile: MenuRow[];
  frame: NavFrame;
  phoneFrame: NavFrame;
  /** The pages that are part of the website, and whether one can be made inside. */
  site: (SitePlace & { holds: boolean })[];
  footer: { id: string; heading: string }[];
  blocks: PageBlockChoices;
  linkChoices: PageChoices;
  snippets: Snippet[];
  author: BodyExtras['author'];
  labels: BodyExtras['labels'];
  siteUrl: string;
  brand: string;
  admin: boolean;
  /** What the header shows besides its links, for the preview beside the editor. */
  chrome: Pick<ComponentProps<typeof Header>, 'services' | 'tools' | 'content'>;
};

const MENU_COLUMNS = 'id, label, url, sort_order, parent_id, page_id, menus!inner(location)';

type Db = Awaited<ReturnType<typeof createClient>>;

/** Every page made in the admin, drafts too, for someone who may see them. */
export async function allPages(db: Db): Promise<PageEditorOptions['pages']> {
  const { data, error } = await db
    .from('custom_pages')
    .select(`${LIST_COLUMNS}, links`)
    .order('created_at')
    .limit(1000);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    ...toListItem(r as unknown as Record<string, unknown>),
    links: ((r as unknown as { links: PageLink[] | null }).links ?? []) as PageLink[],
  }));
}

/** The menus as they are now, links to drafts too. */
export async function menuRows(db: Db): Promise<{ header: MenuRow[]; mobile: MenuRow[] }> {
  const { data, error } = await db
    .from('menu_items')
    .select(MENU_COLUMNS)
    .in('menus.location', ['header', 'mobile'])
    .eq('is_visible', true)
    .order('sort_order')
    .order('id');
  if (error) throw error;
  const rows = (data ?? []) as unknown as (MenuRow & { menus: { location: string } })[];
  const of = (location: string) =>
    rows
      .filter((r) => r.menus.location === location)
      .map(({ id, label, url, sort_order, parent_id, page_id }) => ({
        id,
        label,
        url,
        sort_order,
        parent_id,
        page_id,
      })) satisfies MenuRow[];
  return { header: of('header'), mobile: of('mobile') };
}

export async function getPageEditorOptions(): Promise<PageEditorOptions> {
  const user = await requireRole('editor');
  const db = await createClient();
  const [
    pages,
    menus,
    site,
    tools,
    blocks,
    linkChoices,
    snippets,
    author,
    words,
    settings,
    services,
    moves,
  ] = await Promise.all([
    allPages(db),
    menuRows(db),
    getPageContent('site'),
    getPageContent('free_tools'),
    businessChoices(),
    getPageChoices(db),
    db.from('blog_snippets').select('id, name, content').order('name').limit(100),
    postAuthor(null),
    getPageContent('blog_post'),
    getSettings(),
    Promise.all(
      SERVICE_PAGES.map(async (s) =>
        (await getServicePrices(s.slug))?.cards.length ? [{ slug: s.slug, name: s.name }] : [],
      ),
    ),
    getMoves(),
  ]);
  return {
    pages,
    ...menus,
    frame: navFrame(site, moves),
    phoneFrame: navFrame(site, moves, true),
    site: SITE_PAGES.map(({ route, name, parent }) => ({
      route,
      path: moved(route, moves),
      name: moves.names.get(route) ?? name,
      parent,
      holds: canHoldPages(route) && !moves.removed.has(route),
    })),
    footer: FOOTER_PLACES.map((id) => ({ id, heading: site[id].heading || 'Extra column' })),
    blocks: { ...blocks, services: services.flat() },
    linkChoices,
    snippets: (snippets.data ?? []).map((s) => ({
      id: s.id as string,
      name: s.name as string,
      content: parseContent(s.content),
    })),
    author,
    labels: { ...words.blocks, written_by: words.share.written_by },
    siteUrl: SITE_URL,
    brand: settingText(settings, 'brand.name', 'RankYouSite') || 'RankYouSite',
    admin: roleAtLeast(user.role, 'admin'),
    chrome: {
      services: shownPages(serviceNavItems(), moves),
      tools: toolsWithCopy(tools, moves).filter((t) => t.visible),
      content: { header: site.header, services_menu: site.services_menu },
    },
  };
}

/** One page with its menu place, its earlier states and the addresses that lead to it. */
export async function getPageToEdit(id: string): Promise<{
  page: EditablePage;
  versions: PageVersion[];
  oldAddresses: OldAddress[];
} | null> {
  const db = await createClient();
  const { data, error } = await db
    .from('custom_pages')
    .select(PAGE_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  const row = data as unknown as PageRow | null;
  if (!row) return null;
  const [link, versions, old] = await Promise.all([
    db
      .from('menu_items')
      .select('parent_id, menus!inner(location)')
      .eq('page_id', id)
      .eq('menus.location', 'header')
      .maybeSingle(),
    db
      .from('custom_page_versions')
      .select('id, saved_at, who:profiles(display_name)')
      .eq('page_id', id)
      .order('saved_at', { ascending: false }),
    db.from('redirects').select('id, source, hits').eq('destination', row.path).order('source'),
  ]);
  return {
    page: {
      id: row.id,
      path: row.path,
      status: row.status,
      updated_at: row.updated_at,
      published_at: row.published_at,
      data: { ...pageFromRow(row), header_under: link.data?.parent_id ?? '' },
    },
    versions: (versions.data ?? []).map((v) => ({
      id: v.id,
      saved_at: v.saved_at,
      by: (v.who as unknown as { display_name: string | null } | null)?.display_name ?? '',
    })),
    oldAddresses: (old.data ?? []) as OldAddress[],
  };
}
