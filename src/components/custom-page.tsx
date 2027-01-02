import type { CSSProperties, ReactNode } from 'react';
import { AuthorName, AuthorPhoto } from '@/components/blog/author-box';
import { PageCards } from '@/components/blog/blocks';
import { PostBody, type BodyExtras } from '@/components/blog/post-body';
import { postDate } from '@/components/blog/post-card';
import type { Hero } from '@/components/hero-image';
import { PageHero } from '@/components/page-hero';
import { designStyle } from '@/components/page-design';
import { ShortAnswerBox } from '@/components/short-answer';
import { shownContent, walk } from '@/lib/blog-content';
import { applyLinks, textOn, type PageData } from '@/lib/custom-page';

/**
 * A page made in Admin → Pages. The public page, the full preview and the small
 * preview beside the editor all draw this one component, so it takes everything
 * it needs as props and imports nothing that only runs on the server.
 */
export function CustomPageView({
  page,
  hero,
  trail,
  links,
  extras,
  updated,
  marked = false,
  onHero,
}: {
  page: Pick<PageData, 'title' | 'content' | 'short_answer' | 'design'>;
  hero: Hero | null;
  /** Home › … › this page. */
  trail: { label: string; href?: string }[];
  /** Interlinks with the address each leads to now. */
  links: { text: string; href: string }[];
  extras: BodyExtras;
  /** When it last changed, for the line under the page. */
  updated: string;
  /** In the editor: parts carry data-part, so that a click can open them. */
  marked?: boolean;
  /** In the editor: the button over the hero. */
  onHero?: ReactNode;
}) {
  const { design } = page;
  const doc = applyLinks(page.content, links);
  const pages = extras.pages ?? [];
  // Pages inside this one come last, unless the text has a place for them.
  const placed = [...walk(shownContent(page.content))].some((b) => b.type === 'childPages');
  const part = (name: string) => (marked ? { 'data-part': name } : {});
  const top = design.colours?.top;
  const lightTop = top && hero?.place !== 'behind' && textOn(top) !== '#ffffff';

  return (
    <div className="custom-page" style={designStyle(design)}>
      <div
        {...part('title')}
        className="relative"
        // White is what the hero writes in; on a light colour it writes in navy.
        style={lightTop ? ({ '--color-white': textOn(top) } as CSSProperties) : undefined}
      >
        <PageHero
          trail={design.crumbs ? trail : []}
          heading={page.title || 'Page title'}
          hero={hero}
        />
        {onHero}
      </div>

      <div
        className={`container-page py-12 lg:py-16 ${design.width === 'narrow' ? '[--container-page:800px]' : '[--container-page:1120px]'}`}
      >
        <ShortAnswerBox answer={page.short_answer} part={marked ? 'answer' : undefined} />

        <PostBody doc={doc} extras={extras} marked={marked} />

        {pages.length && !placed ? (
          <div {...part('children')} className="article-body mt-12">
            <PageCards
              pages={pages}
              layout="grid"
              heading={`More about ${page.title || 'this page'}`}
            />
          </div>
        ) : null}

        {design.byline && extras.author ? (
          <div
            {...part('byline')}
            className="mt-12 flex items-center gap-3 border-t border-[var(--border)] pt-6 text-sm text-[var(--text-muted)]"
          >
            <AuthorPhoto author={extras.author} size={40} />
            <p className="m-0">
              {extras.labels.written_by}{' '}
              <AuthorName author={extras.author} className="font-semibold text-[var(--text)]" />
              <br />
              Updated <time dateTime={updated}>{postDate(updated)}</time>
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
