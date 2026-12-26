import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getReviewSummary, reportError, type ReviewSummary } from './queries';
import { supabase } from './supabase';

/** The settings key of the switch in Admin → Website reviews. */
export const ASK_KEY = 'site_reviews.ask';

/**
 * Whether the listing form asks this person for a review of the website: the
 * switch is on and they have not given one. Before migration 0034 there is no
 * switch, so nobody is asked.
 */
export async function asksForSiteReview(db: SupabaseClient, userId: string): Promise<boolean> {
  const { data: setting } = await db
    .from('settings')
    .select('value')
    .eq('key', ASK_KEY)
    .maybeSingle();
  if (setting?.value !== true) return false;
  const { data, error } = await db
    .from('site_reviews')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();
  // A failed read must not stop anyone from adding a listing.
  return !error && !data;
}

/**
 * The home page's star rating: the approved reviews of the website. Until the
 * first one is approved it is the rating of the businesses listed here, which
 * is what the page showed before.
 */
export async function getSiteRating(): Promise<ReviewSummary | null> {
  const { data, error } = await supabase.rpc('site_rating');
  // PGRST202: the function comes with migration 0034.
  if (error?.code !== 'PGRST202') reportError('site_rating', error);
  const row = (data as { average: number | string | null; total: number | string }[] | null)?.[0];
  const count = Number(row?.total ?? 0);
  return count > 0 ? { average: Number(row!.average), count } : getReviewSummary();
}
