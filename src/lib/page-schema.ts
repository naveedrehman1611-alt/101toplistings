import { breadcrumbSchema } from '@/components/json-ld';
import { firstText, pageQuestions, readSchema } from './custom-page';
import type { FullPage } from './custom-pages';
import { FOUNDER_ID } from './founder';
import { stripMarkdown } from './markdown-links';
import { mediaUrl } from './media';
import { metaDescription } from './meta-text';
import { cardsInside, type PageListItem } from './page-tree';
import { SITE_URL } from './site-url';

/** What a page made in the admin tells search engines about itself. Pure: the editor shows it too. */
export function customPageSchema(
  page: FullPage,
  trail: { label: string; href?: string }[],
  pages: PageListItem[],
): Record<string, unknown>[] {
  const p = page.data;
  const url = `${SITE_URL}${page.path}`;
  const org = { '@id': `${SITE_URL}/#organization` };
  const description = p.seo_description || metaDescription(firstText(p), p.title);
  const image = p.hero.place !== 'none' && p.hero.image ? p.hero.image : p.og_image;
  const above = trail.at(-2)?.href;
  const inside = cardsInside({ id: page.id }, pages);
  const partOf =
    above && above !== '/'
      ? { '@type': 'WebPage', '@id': `${SITE_URL}${above}`, name: trail.at(-2)?.label }
      : { '@id': `${SITE_URL}/#website` };

  const main: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': p.schema_type,
    '@id': `${url}#page`,
    url,
    name: p.title,
    description,
    ...(image ? { image: mediaUrl(image.path) } : {}),
  };
  if (p.schema_type === 'Service') {
    Object.assign(main, { provider: org, areaServed: 'Worldwide' });
  } else {
    Object.assign(main, {
      isPartOf: partOf,
      inLanguage: 'en',
      ...(page.published_at ? { datePublished: page.published_at } : {}),
      dateModified: page.updated_at,
      publisher: org,
      ...(p.schema_type === 'Article'
        ? { headline: p.title, mainEntityOfPage: url, author: { '@id': FOUNDER_ID } }
        : {}),
      ...(inside.length
        ? {
            hasPart: inside.map((c) => ({
              '@type': 'WebPage',
              '@id': `${SITE_URL}${c.path}`,
              name: c.title,
            })),
          }
        : {}),
    });
  }

  const questions = p.faq_schema ? pageQuestions(p) : [];
  const own = readSchema(p.schema_custom);
  return [
    main,
    // Only what a visitor can see is marked up.
    ...(p.design.crumbs ? [breadcrumbSchema(trail, page.path)] : []),
    ...(questions.length
      ? [
          {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: questions.map((q) => ({
              '@type': 'Question',
              name: q.question,
              acceptedAnswer: { '@type': 'Answer', text: stripMarkdown(q.answer) },
            })),
          },
        ]
      : []),
    ...('data' in own ? own.data : []),
  ];
}
