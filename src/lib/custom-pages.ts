import 'server-only';
import { cache } from 'react';
import type { Metadata } from 'next';
import type { ArticleListing } from '@/components/blog/blocks';
import type { PageCard } from '@/components/blog/blocks';
import { businessKey, type BodyExtras } from '@/components/blog/post-body';
import { listingIds, shownContent, walk, type Doc, type PriceItem } from './blog-content';
import { articleListings, postAuthor } from './blog-extras';
import { getPageContent } from './content/get';
import { firstText, parsePage, type PageData, type PageImage } from './custom-page';
import { mediaUrl } from './media';
import { toListItem, type PageListItem } from './page-tree';
import {
  getCategories,
  getCities,
  getSettings,
  reportError,
  searchListings,
  settingText,
} from './queries';
import { SHARE_IMAGE, metaDescription, pageMetadata, titleWithBrand } from './seo';
import { getServicePrices, orderPath } from './service-pricing';
import { supabase } from './supabase';

/**
 * Pages made in Admin → Pages, as visitors get them. Every read here goes
 * through the cached anon client, so only published pages are ever seen, and a
 * save in the admin expires the cache.
 */

const IMAGE = 'id, path, alt, width, height';
/** Everything of a page, with its pictures. */
export const PAGE_COLUMNS = `*,
  hero:media!custom_pages_hero_image_id_fkey(${IMAGE}),
  hero_phone:media!custom_pages_hero_phone_image_id_fkey(${IMAGE}),
  og:media!custom_pages_og_image_id_fkey(${IMAGE})`;

export type PageRow = Record<string, unknown> & {
  id: string;
  path: string;
  title: string;
  status: 'draft' | 'published';
  published_at: string | null;
  created_at: string;
  updated_at: string;
  hero: PageImage | null;
  hero_phone: PageImage | null;
  og: PageImage | null;
};

/** The columns of a page as the editor and the page itself use them. */
export function pageFromRow(row: PageRow): PageData {
  return parsePage({
    ...row,
    short_answer: row.short_answer ?? {},
    og_image: row.og,
    schema_custom:
      typeof row.schema_custom === 'string'
        ? row.schema_custom
        : row.schema_custom
          ? JSON.stringify(row.schema_custom, null, 2)
          : '',
    hero: {
      image: row.hero,
      phone: row.hero_phone,
      alt: row.hero_alt,
      place: row.hero_place,
      x: row.hero_focus_x,
      y: row.hero_focus_y,
      dark: row.hero_dark,
    },
  });
}

export const LIST_COLUMNS =
  'id, path, title, parent_id, parent_path, show_on_parent, header_place, header_label, footer_place, noindex, redirect_to, seo_description, short_answer, design, status, updated_at';

/** Every published page, in the order they were made. */
export const getLivePages = cache(async function getLivePages(): Promise<PageListItem[]> {
  const { data, error } = await supabase
    .from('custom_pages')
    .select(LIST_COLUMNS)
    .eq('status', 'published')
    .order('created_at')
    .limit(1000);
  reportError('custom_pages.select', error);
  return (data ?? []).map(toListItem);
});

export type FullPage = {
  id: string;
  path: string;
  data: PageData;
  updated_at: string;
  published_at: string | null;
};

/** The published page at an address, or null. */
export const getPageAt = cache(async function getPageAt(path: string): Promise<FullPage | null> {
  // The list is small and already read by the header, so most misses cost nothing.
  const hit = (await getLivePages()).find((p) => p.path === path);
  if (!hit) return null;
  const { data, error } = await supabase
    .from('custom_pages')
    .select(PAGE_COLUMNS)
    .eq('id', hit.id)
    .maybeSingle();
  reportError('custom_pages.select', error);
  const row = data as unknown as PageRow | null;
  if (!row) return null;
  return {
    id: row.id,
    path: row.path,
    data: pageFromRow(row),
    updated_at: row.updated_at,
    published_at: row.published_at,
  };
});

// ---------------------------------------------------------------------------
// What a page needs besides its own row
// ---------------------------------------------------------------------------

/** The businesses, prices, listings and pages a page's blocks show. */
export async function pageExtras(
  doc: Doc,
  pages: PageCard[],
  preview = false,
): Promise<BodyExtras> {
  const blocks = [...walk(shownContent(doc))];
  const wanted = new Map(
    blocks
      .filter((b) => b.type === 'businesses')
      .map((b) => [businessKey(b.attrs), b.attrs ?? {}] as const),
  );
  const services = [
    ...new Set(
      blocks.flatMap((b) =>
        b.type === 'pricing' && b.attrs?.service ? [String(b.attrs.service)] : [],
      ),
    ),
  ];
  const [author, listings, businesses, prices, { blocks: labels, share }] = await Promise.all([
    postAuthor(null),
    articleListings(listingIds(doc)),
    Promise.all([...wanted].map(async ([key, a]) => [key, await businessesOf(a)] as const)),
    Promise.all(services.map(async (s) => [s, await pricesOf(s)] as const)),
    getPageContent('blog_post'),
  ]);
  return {
    author,
    listings,
    businesses: Object.fromEntries(businesses),
    prices: Object.fromEntries(prices),
    pages,
    labels: {
      written_by: share.written_by,
      view_profile: labels.view_profile,
      newsletter_heading: labels.newsletter_heading,
      newsletter_text: labels.newsletter_text,
    },
    ...(preview ? { preview: true } : {}),
  };
}

async function businessesOf(a: Record<string, unknown>): Promise<ArticleListing[]> {
  const found = await searchListings({
    categoryId: a.category ? String(a.category) : undefined,
    cityId: a.city ? String(a.city) : undefined,
    limit: Number(a.count) || 6,
  });
  const cards = await articleListings(found.map((l) => l.id));
  return found.flatMap((l) => cards[l.id] ?? []);
}

/** A service's saved prices, each card leading to its order page. */
async function pricesOf(service: string): Promise<PriceItem[]> {
  const prices = await getServicePrices(service);
  return (prices?.cards ?? []).map((c) => ({
    name: c.name,
    price: c.price,
    per: c.per,
    text: c.body,
    points: c.points.join('\n'),
    label: c.button,
    href: orderPath(service, c.slug),
    recommended: c.recommended,
  }));
}

/** Names for the pickers of the “businesses” block. */
export async function businessChoices(): Promise<{
  categories: { id: string; name: string }[];
  cities: { id: string; name: string }[];
}> {
  const [categories, cities] = await Promise.all([getCategories(), getCities()]);
  const names = (list: { id: string; name: string }[]) =>
    list.map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  return { categories: names(categories), cities: names(cities) };
}

// ---------------------------------------------------------------------------
// Search engines
// ---------------------------------------------------------------------------

export async function customPageMetadata(page: FullPage): Promise<Metadata> {
  const p = page.data;
  const brand = settingText(await getSettings(), 'brand.name', 'RankYouSite') || 'RankYouSite';
  const title = titleWithBrand(p.seo_title || p.title, brand);
  const plain = typeof title === 'string' ? title : p.seo_title || p.title;
  const description = p.seo_description || metaDescription(firstText(p), p.title);
  const share = p.og_image ?? (p.hero.place !== 'none' ? p.hero.image : null);
  return pageMetadata(page.path, {
    title,
    description,
    ...(p.noindex ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title: plain,
      description,
      ...(p.schema_type === 'Article'
        ? {
            type: 'article',
            ...(page.published_at ? { publishedTime: page.published_at } : {}),
            modifiedTime: page.updated_at,
          }
        : {}),
      images: [
        share
          ? {
              url: mediaUrl(share.path),
              width: share.width ?? undefined,
              height: share.height ?? undefined,
              alt: share.alt || p.hero.alt || p.title,
            }
          : SHARE_IMAGE,
      ],
    },
  });
}
