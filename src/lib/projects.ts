import 'server-only';
import { cache } from 'react';
import { supabase } from './supabase';
import { getMediaByIds, reportError } from './queries';
import { mediaUrl } from './media';
import { getTestimonials, type Testimonial } from './testimonials';

export type ProjectImage = { src: string; alt: string; width: number; height: number };

export type Project = {
  slug: string;
  name: string;
  summary: string;
  client_name: string | null;
  website_url: string | null;
  client_text: string;
  need_text: string;
  web_line: string;
  web_points: string;
  seo_line: string;
  seo_points: string;
  results: string;
  seo_title: string | null;
  seo_description: string | null;
  on_web: boolean;
  on_seo: boolean;
  on_about: boolean;
  updated_at: string;
  cover: ProjectImage | null;
  logo: ProjectImage | null;
  gallery: ProjectImage[];
  /** What this client said, while that testimonial is shown. */
  testimonial: Testimonial | null;
};

type Row = Omit<Project, 'cover' | 'logo' | 'gallery' | 'testimonial'> & {
  cover_id: string | null;
  logo_id: string | null;
  gallery: string[] | null;
  testimonial_id: string | null;
};

/** The published projects in the order set in the admin; none before migration 0041. */
export const getProjects = cache(async function getProjects(): Promise<Project[]> {
  const { data, error } = await supabase
    .from('projects')
    .select(
      'slug, name, summary, client_name, website_url, client_text, need_text, web_line, ' +
        'web_points, seo_line, seo_points, results, seo_title, seo_description, on_web, on_seo, ' +
        'on_about, updated_at, cover_id, logo_id, gallery, testimonial_id',
    )
    .eq('is_published', true)
    .order('sort_order')
    .order('created_at', { ascending: false });
  reportError('projects.select', error);
  const rows = (data ?? []) as unknown as Row[];
  if (rows.length === 0) return [];

  const ids = new Set(
    rows.flatMap((r) => [r.cover_id, r.logo_id, ...(r.gallery ?? [])]).filter((id) => id !== null),
  );
  const [media, testimonials] = await Promise.all([
    ids.size ? getMediaByIds([...ids]) : [],
    rows.some((r) => r.testimonial_id) ? getTestimonials() : [],
  ]);
  const byId = new Map(media.map((m) => [m.id, m]));
  const picture = (id: string | null, alt: string): ProjectImage | null => {
    const m = id ? byId.get(id) : undefined;
    return m
      ? {
          src: mediaUrl(m.path),
          alt: m.alt?.trim() || alt,
          width: m.width ?? 1200,
          height: m.height ?? 750,
        }
      : null;
  };
  return rows.map(({ cover_id, logo_id, gallery, testimonial_id, ...r }) => ({
    ...r,
    cover: picture(cover_id, `${r.name} website`),
    logo: picture(logo_id, `${r.name} logo`),
    gallery: (gallery ?? []).flatMap((id) => picture(id, `A page of the ${r.name} website`) ?? []),
    testimonial: testimonials.find((t) => t.id === testimonial_id) ?? null,
  }));
});
