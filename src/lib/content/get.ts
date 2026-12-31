import 'server-only';
import { cache } from 'react';
import { getMediaByIds, getSettings, reportError, settingText } from '../queries';
import { supabase } from '../supabase';
import { mediaUrl } from '../media';
import { canonicalHref } from '../legacy-redirects';
import { isRemoved, moved, movedText, type Moves } from '../moves';
import { getLivePages } from '../custom-pages';
import { linkTargets } from '../page-tree';
import { renderScope, type ContentRow, type SitePreview } from '../render-scope';
import { arrange } from '../site-layout';
import { siteParts } from '../site-parts';
import { getMoves, getSiteSettings, siteSettings } from '../site-settings';
import { linkTexts } from '../text-links';
import { CONTENT_PAGES, sectionFor, type PageId } from './registry';
import {
  fillBrand,
  isUuid,
  readStoredSection,
  type Field,
  type ImageField,
  type ImageValue,
  type SectionSpec,
  type SectionValues,
  type StoredImage,
} from './schema';

type Row = ContentRow & { key: string };

/**
 * Every override row, once per render. The table holds one row per edited
 * section, so it stays small; the anon client caches the read under
 * pg:site_content, which saveContent() expires. A failed read (the migration
 * not applied yet, say) is logged and the pages render their defaults.
 */
const getRows = cache(async function getRows(): Promise<Map<string, Row>> {
  const { data, error } = await supabase.from('site_content').select('key, data, is_enabled');
  reportError('site_content.select', error);
  return new Map(((data ?? []) as Row[]).map((r) => [r.key, r]));
});

/** The saved words of one section, or the ones being looked at in the preview. */
const rowOf = (rows: Map<string, Row>, preview: SitePreview | null, key: string) =>
  preview?.rows.has(key) ? preview.rows.get(key) : rows.get(key);

/**
 * The words of a page with links laid on them (Admin → Pages → Interlinks), by
 * section. Only a page somebody set links on costs anything here.
 */
const linked = cache(async function linked(
  route: string,
  preview: SitePreview | null,
): Promise<{
  values: Record<string, Record<string, unknown>>;
  left: { text: string; href: string }[];
}> {
  const [rows, settings, pages, moves] = await Promise.all([
    getRows(),
    siteSettings(route),
    getLivePages(),
    getMoves(),
  ]);
  const links = linkTargets(settings?.links ?? [], pages, moves);
  if (!links.length) return { values: {}, left: [] };
  const parts = siteParts(route);
  const values: Record<string, Record<string, unknown>> = {};
  const texts = arrange(
    parts.map((p) => p.key),
    settings?.layout ?? null,
  ).flatMap((item) => {
    const part = item.hidden ? undefined : parts.find((p) => p.key === item.key);
    return (part?.texts ?? []).flatMap((t) => {
      const [page, section] = t.id.split('.');
      const spec = t.shared ? null : sectionFor(page, section);
      const row = rowOf(rows, preview, t.id);
      if (!spec || (spec.hideable !== false && row?.is_enabled === false)) return [];
      values[t.id] ??= readStoredSection(spec, row?.data);
      return [{ id: t.id, fields: spec.fields, only: t.fields }];
    });
  });
  const done = linkTexts(texts, values, links);
  return { values: done.values, left: links.filter((l) => !done.found.has(l)) };
});

/** The links whose words are not in the page's own texts: its added parts may have them. */
export async function linksLeft(route: string): Promise<{ text: string; href: string }[]> {
  return (await linked(route, renderScope().preview)).left;
}

/** The page of the website each section belongs to. */
const ownerOf = (() => {
  let owners: Map<string, string> | null = null;
  return (key: string, routes: Iterable<string>) => {
    owners ??= new Map();
    for (const route of routes) {
      for (const part of siteParts(route)) {
        for (const t of part.texts) if (!t.shared) owners.set(t.id, route);
      }
    }
    return owners.get(key);
  };
})();

function collectMediaIds(field: Field, value: unknown, out: Set<string>) {
  if (field.kind === 'image') {
    const id = (value as StoredImage).media_id;
    if (isUuid(id)) out.add(id);
  } else if (field.kind === 'list') {
    for (const item of value as Record<string, unknown>[]) {
      for (const [k, sub] of Object.entries(field.item)) collectMediaIds(sub, item[k], out);
    }
  }
}

type Media = Map<
  string,
  { path: string; alt: string | null; width: number | null; height: number | null }
>;

function resolveImage(
  field: ImageField,
  stored: StoredImage,
  media: Media,
  brand: string,
): ImageValue {
  const row = stored.media_id ? media.get(stored.media_id) : undefined;
  // Alt text written in the section wins; then the library's alt; then the default's.
  const alt = fillBrand(stored.alt.trim() || row?.alt?.trim() || '', brand);
  return row
    ? { src: mediaUrl(row.path), alt, width: row.width, height: row.height }
    : { src: field.default.src, alt, width: null, height: null };
}

function resolveField(
  field: Field,
  value: unknown,
  media: Media,
  brand: string,
  moves: Moves,
): unknown {
  switch (field.kind) {
    case 'text':
    case 'textarea': {
      const text = fillBrand(value as string, brand);
      return field.markdown ? movedText(text, moves) : text;
    }
    case 'link': {
      const l = value as { label: string; href: string };
      // A saved link can predate a route change: render the final URL, not a redirect.
      const href = canonicalHref(l.href);
      return {
        label: fillBrand(l.label, brand),
        href: moved(href, moves),
        ...(isRemoved(href, moves) ? { gone: true } : {}),
      };
    }
    case 'image':
      return resolveImage(field, value as StoredImage, media, brand);
    case 'list':
      return (value as Record<string, unknown>[]).map((item) => {
        const out: Record<string, unknown> = {};
        for (const [k, sub] of Object.entries(field.item)) {
          out[k] = resolveField(sub, item[k], media, brand, moves);
        }
        return out;
      });
    default:
      return value;
  }
}

/**
 * Every section of one page, resolved: overrides over defaults, {brand}
 * filled in, images turned into URLs. Sections nobody edited come back as the
 * code defaults, so this never returns less than the original page had.
 */
export function getPageContent<P extends PageId>(page: P): Promise<PageContent<P>> {
  return read(page, renderScope().preview) as Promise<PageContent<P>>;
}

type PageContent<P extends PageId> = {
  [S in keyof (typeof CONTENT_PAGES)[P]['sections']]: SectionValues<
    (typeof CONTENT_PAGES)[P]['sections'][S]
  >;
};

/** `preview` is part of the key: the layout may have read the same page before it. */
const read = cache(async function read(page: PageId, preview: SitePreview | null) {
  const spec = CONTENT_PAGES[page];
  const sections = spec.sections as Record<string, SectionSpec>;
  const [rows, settings, moves, changed] = await Promise.all([
    getRows(),
    getSettings(),
    getMoves(),
    getSiteSettings(),
  ]);
  const brand = settingText(settings, 'brand.name', 'RankYouSite') || 'RankYouSite';
  const withLinks = [
    ...[...changed.values()].filter((s) => s.links.length).map((s) => s.route),
    ...(preview?.settings?.links.length ? [preview.route] : []),
  ];

  const stored = await Promise.all(
    Object.entries(sections).map(async ([name, section]) => {
      const key = `${page}.${name}`;
      const row = rowOf(rows, preview, key);
      const owner = withLinks.length ? ownerOf(key, withLinks) : undefined;
      const words = owner && withLinks.includes(owner) ? (await linked(owner, preview)).values : {};
      return {
        name,
        section,
        values: words[key] ?? readStoredSection(section, row?.data),
        visible: section.hideable === false ? true : (row?.is_enabled ?? true),
        edited: Boolean(row),
      };
    }),
  );

  const ids = new Set<string>();
  for (const { section, values } of stored) {
    for (const [k, field] of Object.entries(section.fields)) collectMediaIds(field, values[k], ids);
  }
  const media: Media = new Map(
    (ids.size ? await getMediaByIds([...ids]) : []).map((m) => [m.id, m]),
  );

  const out: Record<string, Record<string, unknown>> = {};
  for (const { name, section, values, visible, edited } of stored) {
    const resolved: Record<string, unknown> = { visible, edited };
    for (const [k, field] of Object.entries(section.fields)) {
      resolved[k] = resolveField(field, values[k], media, brand, moves);
    }
    out[name] = resolved;
  }
  return out;
});
