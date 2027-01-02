import 'server-only';
import type { ArticleListing } from '@/components/blog/blocks';
import type { PostAuthor } from '@/components/blog/author-box';
import { getPageContent } from './content/get';
import { stripMarkdown } from './markdown-links';
import { mediaUrl } from './media';
import { moved } from './moves';
import { getMoves } from './site-settings';
import {
  getCardLogos,
  getCategories,
  getCities,
  getListingCardsByIds,
  type BlogAuthorRow,
} from './queries';

/** The post's own author, or the About page's founder unless that section is hidden. */
export async function postAuthor(
  chosen: BlogAuthorRow | null | undefined,
): Promise<PostAuthor | null> {
  if (chosen) {
    return {
      name: chosen.name,
      role: chosen.role ?? '',
      bio: chosen.bio ?? '',
      photo: chosen.photo ? mediaUrl(chosen.photo.path) : null,
      href: chosen.profile_url ?? '',
      founder: false,
    };
  }
  const { founder } = await getPageContent('about');
  if (!founder.visible || !founder.name) return null;
  return {
    name: founder.name,
    role: founder.role,
    // Written with links for the About page; here it is plain text.
    bio: stripMarkdown(founder.bio),
    photo: founder.photo.src || null,
    href: moved('/about', await getMoves()),
    founder: true,
  };
}

/** The business cards an article shows, by listing id. */
export async function articleListings(ids: string[]): Promise<Record<string, ArticleListing>> {
  if (!ids.length) return {};
  const [cards, logos, cities, categories] = await Promise.all([
    getListingCardsByIds(ids),
    getCardLogos(ids),
    getCities(),
    getCategories(),
  ]);
  return Object.fromEntries(
    cards.map((c) => [
      c.id,
      {
        slug: c.slug,
        name: c.name,
        place: cities.find((x) => x.id === c.city_id)?.name ?? '',
        category: categories.find((x) => x.id === c.category_id)?.name ?? '',
        logo: logos.get(c.id) ?? null,
        rating:
          c.review_count > 0 && c.rating_average !== null
            ? `★ ${Number(c.rating_average).toFixed(1)}`
            : '',
      },
    ]),
  );
}
