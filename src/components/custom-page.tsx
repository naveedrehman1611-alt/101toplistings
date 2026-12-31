import type { CSSProperties, ReactNode } from 'react';
import { AuthorName, AuthorPhoto } from '@/components/blog/author-box';
import { PageCards } from '@/components/blog/blocks';
import { PostBody, type BodyExtras } from '@/components/blog/post-body';
import { postDate } from '@/components/blog/post-card';
import type { Hero } from '@/components/hero-image';
import { InlineMarkdown } from '@/components/markdown';
import { PageHero } from '@/components/page-hero';
import { FONT_FAMILY } from '@/components/page-fonts';
import { shownContent, walk } from '@/lib/blog-content';
import { applyLinks, contrast, textOn, type PageData, type PageDesign } from '@/lib/custom-page';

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
  const answer = page.short_answer;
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
        {answer.question || answer.answer ? (
          <section
            {...part('answer')}
            aria-labelledby={answer.question ? 'short-answer' : undefined}
            className="surface-card border-l-primary-container mb-10 border-l-4 p-5 sm:p-6"
          >
            {answer.question ? (
              <h2
                id="short-answer"
                className="font-display m-0 text-xl font-bold text-[var(--text)]"
              >
                {answer.question}
              </h2>
            ) : null}
            {answer.answer ? (
              <p className="m-0 mt-2 leading-relaxed text-[var(--text)]">
                <InlineMarkdown text={answer.answer} />
              </p>
            ) : null}
          </section>
        ) : null}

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

/** The page's own fonts and colours, as the variables the site's classes read. */
function designStyle({ fonts, colours }: PageDesign): CSSProperties {
  const vars: Record<string, string> = {};
  if (fonts) {
    vars['--font-display'] = FONT_FAMILY[fonts.heading];
    vars['--font-sans'] = FONT_FAMILY[fonts.text];
    // The body took the site's font before this box could change it.
    vars['--font-label-md'] = FONT_FAMILY[fonts.text];
    vars['--font-body-sm'] = FONT_FAMILY[fonts.text];
    vars.fontFamily = FONT_FAMILY[fonts.text];
  }
  if (colours) {
    const { button, top, page } = colours;
    vars['--color-primary-container'] = button;
    vars['--color-on-primary'] = textOn(button);
    vars['--color-primary'] = `color-mix(in oklab, ${button} 82%, black)`;
    vars['--color-hero-navy'] = top;
    vars.backgroundColor = page;
    // Links in the text take the button colour where it can be read.
    if (contrast(button, page) >= 4.5) vars['--color-brand-700'] = button;
    if (textOn(page) === '#ffffff') {
      vars['--text'] = '#f8fafc';
      vars['--text-muted'] = '#d3dbe8';
      vars['--border'] = 'rgb(255 255 255 / 0.22)';
      vars['--surface'] = `color-mix(in oklab, ${page} 88%, white)`;
      vars['--surface-2'] = `color-mix(in oklab, ${page} 82%, white)`;
      if (contrast(button, page) < 4.5) vars['--color-brand-700'] = '#a7e3b4';
    }
  }
  return vars as CSSProperties;
}
