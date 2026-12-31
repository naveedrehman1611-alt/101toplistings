import type { Metadata } from 'next';
import { customMetadata, customPageAt } from '@/components/custom-page-route';
import { redirectOrNotFound } from '@/lib/redirects';

// Matches only URLs no other route claims: the pages made in Admin → Pages, then
// the stored redirects, then the 404. Every other route keeps its ISR caching.
//
// Rendered per request: a cached result would keep serving an old redirect (or
// an old 404) after the table changes, and the lookup also counts the hit. The
// pages' own data is cached, so a published page costs no database call.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ path: string[] }> };

// Segments arrive percent-encoded, matching how redirect sources are stored.
const address = async (params: Props['params']) => `/${(await params).path.join('/')}`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return (await customMetadata(await address(params))) ?? {};
}

export default async function CatchAll({ params }: Props) {
  const path = await address(params);
  return (await customPageAt(path)) ?? (await redirectOrNotFound(path));
}
