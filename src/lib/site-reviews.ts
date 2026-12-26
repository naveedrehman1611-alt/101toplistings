import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSettings, reportError, settingText, type ReviewSummary } from './queries';
import type { SiteReviewStep } from './listing-rules';
import { supabase } from './supabase';

/** The settings keys behind the controls in Admin → Website reviews. */
export const ASK_KEY = 'site_reviews.ask';
export const STARS_KEY = 'site_reviews.stars_required';
export const TRUSTPILOT_KEY = 'site_reviews.trustpilot_url';

/**
 * How the listing form asks this person for a review of the website, or null
 * when it does not: the step is switched off or they have given one. Before
 * migration 0034 there is no switch, so nobody is asked.
 */
export async function siteReviewStep(
  db: SupabaseClient,
  userId: string,
): Promise<SiteReviewStep | null> {
  const { data: settings } = await db
    .from('settings')
    .select('key, value')
    .in('key', [ASK_KEY, STARS_KEY]);
  const on = (key: string) => settings?.find((s) => s.key === key)?.value === true;
  if (!on(ASK_KEY)) return null;
  const { data, error } = await db
    .from('site_reviews')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();
  // A failed read must not stop anyone from adding a listing.
  if (error || data) return null;
  return on(STARS_KEY) ? 'required' : 'optional';
}

/** The average of the approved reviews of the website; null while there are none. */
export async function getSiteRating(): Promise<ReviewSummary | null> {
  const { data, error } = await supabase.rpc('site_rating');
  // PGRST202: the function comes with migration 0034.
  if (error?.code !== 'PGRST202') reportError('site_rating', error);
  const row = (data as { average: number | string | null; total: number | string }[] | null)?.[0];
  const count = Number(row?.total ?? 0);
  return count > 0 ? { average: Number(row!.average), count } : null;
}

/** Where a visitor can review the website: our Trustpilot page, the listing form, or nowhere. */
export async function getReviewPlaces(): Promise<{ trustpilot: string; inListingForm: boolean }> {
  const settings = await getSettings();
  return {
    trustpilot: settingText(settings, TRUSTPILOT_KEY).trim(),
    inListingForm: settings[ASK_KEY] === true,
  };
}
