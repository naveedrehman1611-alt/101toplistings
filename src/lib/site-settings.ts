import 'server-only';
import { cache } from 'react';
import { parseLayout, type LayoutItem } from './site-layout';
import {
  NO_HERO,
  parseDesign,
  parseHero,
  parseLinks,
  type PageDesign,
  type PageHeroSettings,
  type PageImage,
  type PageLink,
  type ShortAnswer,
} from './custom-page';
import { readMoves, type Moves } from './moves';
import { reportError } from './queries';
import { renderScope } from './render-scope';
import { supabase } from './supabase';

/**
 * What Admin → Pages adds to a page that is part of the code: the order of its
 * parts, new parts, the short answer, links in the text, look, hero picture,
 * name and address. A page without a row is exactly as the code makes it.
 */
export type SiteSettings = {
  route: string;
  /** Its address, when that is no longer the route itself. */
  path: string | null;
  short_name: string;
  layout: LayoutItem[] | null;
  short_answer: ShortAnswer;
  links: PageLink[];
  /** Null keeps the website's own look. */
  design: PageDesign | null;
  hero: PageHeroSettings;
  /** Null while nobody set one: then the code's own. Empty when it was taken out. */
  focus_keyword: string | null;
  other_keywords: string[];
  first_hand: boolean;
  faq_schema: boolean;
  locked: boolean;
  deleted_at: string | null;
  redirect_to: string | null;
  updated_at: string;
};

const IMAGE = 'id, path, alt, width, height';
export const SETTINGS_COLUMNS = `*,
  hero:media!site_page_settings_hero_image_id_fkey(${IMAGE}),
  hero_phone:media!site_page_settings_hero_phone_image_id_fkey(${IMAGE})`;

export type SettingsRow = Record<string, unknown> & {
  route: string;
  hero: PageImage | null;
  hero_phone: PageImage | null;
};

export function settingsFromRow(row: SettingsRow): SiteSettings {
  const answer = (row.short_answer ?? {}) as Partial<ShortAnswer>;
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  return {
    route: row.route,
    path: (row.path as string | null) ?? null,
    short_name: text(row.short_name),
    layout: parseLayout(row.layout),
    short_answer: { question: text(answer.question), answer: text(answer.answer) },
    links: parseLinks(row.links),
    design: row.design ? parseDesign(row.design) : null,
    hero: row.hero
      ? parseHero({
          image: row.hero,
          phone: row.hero_phone,
          alt: row.hero_alt,
          place: row.hero_place,
          x: row.hero_focus_x,
          y: row.hero_focus_y,
          dark: row.hero_dark,
        })
      : NO_HERO,
    focus_keyword: (row.focus_keyword as string | null) ?? null,
    other_keywords: Array.isArray(row.other_keywords) ? (row.other_keywords as string[]) : [],
    first_hand: row.first_hand === true,
    faq_schema: row.faq_schema !== false,
    locked: row.locked === true,
    deleted_at: (row.deleted_at as string | null) ?? null,
    redirect_to: (row.redirect_to as string | null) ?? null,
    updated_at: text(row.updated_at),
  };
}

/**
 * Every changed page of the website, once per render. The table holds one row
 * for each page somebody changed, so it stays small; the anon client caches the
 * read, and a save in the admin expires it. A failed read is logged and the
 * pages come out as the code makes them.
 */
const readAll = cache(async function readAll(): Promise<SiteSettings[]> {
  const { data, error } = await supabase.from('site_page_settings').select(SETTINGS_COLUMNS);
  reportError('site_page_settings.select', error);
  return ((data ?? []) as unknown as SettingsRow[]).map(settingsFromRow);
});

export const getSiteSettings = cache(async function getSiteSettings(): Promise<
  ReadonlyMap<string, SiteSettings>
> {
  return new Map((await readAll()).map((s) => [s.route, s]));
});

/** One page's settings as this render should show them; null when it has none. */
export async function siteSettings(route: string): Promise<SiteSettings | null> {
  const { preview } = renderScope();
  if (preview?.route === route) return preview.settings;
  return (await getSiteSettings()).get(route) ?? null;
}

/** Where the pages that were moved or removed are found now. */
export const getMoves = cache(async (): Promise<Moves> =>
  readMoves([...(await getSiteSettings()).values()]),
);
