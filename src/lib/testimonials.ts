import 'server-only';
import { cache } from 'react';
import { supabase } from './supabase';
import { mediaUrl } from './media';
import { reportError } from './queries';

export type TestimonialImage = { url: string; alt: string | null };

export type Testimonial = {
  id: string;
  person_name: string;
  quote: string;
  rating: number;
  company_name: string | null;
  company_url: string | null;
  /** What the company does, in a few words. */
  company_does: string | null;
  photo: TestimonialImage | null;
  logo: TestimonialImage | null;
};

type Media = { path: string; alt: string | null } | null;

/** The published testimonials in the order set in the admin; none before migration 0034. */
export const getTestimonials = cache(async function getTestimonials(): Promise<Testimonial[]> {
  const { data, error } = await supabase
    .from('testimonials')
    .select(
      'id, person_name, quote, rating, company_name, company_url, company_does, ' +
        'photo:media!testimonials_photo_id_fkey(path, alt), ' +
        'logo:media!testimonials_logo_id_fkey(path, alt)',
    )
    .eq('is_published', true)
    .order('sort_order')
    .order('created_at', { ascending: false });
  reportError('testimonials.select', error);
  const picture = (m: Media) => (m ? { url: mediaUrl(m.path), alt: m.alt } : null);
  return (
    (data ?? []) as unknown as (Omit<Testimonial, 'photo' | 'logo'> & {
      photo: Media;
      logo: Media;
    })[]
  ).map((t) => ({ ...t, photo: picture(t.photo), logo: picture(t.logo) }));
});
