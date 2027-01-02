import type { ComponentProps, CSSProperties, ReactNode } from 'react';
import { permanentRedirect } from 'next/navigation';
import { PostBody } from '@/components/blog/post-body';
import { JsonLd, breadcrumbSchema } from '@/components/json-ld';
import { PageFontsBox } from '@/components/page-fonts-box';
import { PageHero } from '@/components/page-hero';
import { ShortAnswerBox } from '@/components/short-answer';
import { fullFaq, shownContent, walk, type FaqItem } from '@/lib/blog-content';
import { linksLeft } from '@/lib/content/get';
import { applyLinks, textOn, type PageColours } from '@/lib/custom-page';
import { getLivePages, pageExtras } from '@/lib/custom-pages';
import { stripMarkdown } from '@/lib/markdown-links';
import { moved } from '@/lib/moves';
import { cardsInside, heroOf } from '@/lib/page-tree';
import { renderScope } from '@/lib/render-scope';
import { arrange, type LayoutItem } from '@/lib/site-layout';
import { hasTop, siteParts } from '@/lib/site-parts';
import { getMoves, getSiteSettings, siteSettings } from '@/lib/site-settings';

/*
 * How a page of the website takes what Admin → Pages keeps about it. Each page
 * file gives its hero and its parts; order, hidden parts, new parts, the hero
 * picture and the look are added here. Without a row for the page nothing is
 * added, and it comes out as it always did.
 */

/**
 * Called first by every page of the website. A page that was moved or removed
 * sends its visitor on, unless it is being drawn at its new address or in the
 * preview.
 */
export async function openSitePage(route: string): Promise<void> {
  const { at, preview } = renderScope();
  if (at === route || preview?.route === route) return;
  if (!(await getSiteSettings()).has(route)) return;
  const to = (await getMoves()).to.get(route);
  if (to) permanentRedirect(to);
}

/** The parts hidden on one page only, for a page whose other parts lead to them. */
export async function hiddenParts(route: string): Promise<ReadonlySet<string>> {
  const layout = (await siteSettings(route))?.layout ?? [];
  return new Set(layout.filter((i) => i.hidden).map((i) => i.key));
}

/** The page's own parts that are on it now, in the order the admin gave them. */
export async function shownParts(route: string): Promise<string[]> {
  const keys = siteParts(route)
    .slice(hasTop(route) ? 1 : 0)
    .map((p) => p.key);
  return arrange(keys, (await siteSettings(route))?.layout ?? null)
    .filter((i) => !i.hidden && !i.content)
    .map((i) => i.key);
}

type Trail = { label: string; href?: string }[];

/**
 * The top of a page: its breadcrumbs with the names and addresses the pages have
 * now (none when they are switched off for it), its address and its picture.
 */
export async function siteTop(route: string, trail: Trail) {
  const [moves, settings] = await Promise.all([getMoves(), siteSettings(route)]);
  const now =
    settings?.design?.crumbs === false
      ? []
      : trail
          .filter((c) => !c.href || !moves.removed.has(c.href))
          .map((c) =>
            c.href
              ? { label: moves.names.get(c.href) ?? c.label, href: moved(c.href, moves) }
              : { label: settings?.short_name || c.label },
          );
  return { trail: now, path: moved(route, moves), hero: settings ? heroOf(settings.hero) : null };
}

/** The website's hero with the picture chosen for this page. */
export async function SiteHero({
  route,
  trail,
  schema = true,
  ...hero
}: Omit<ComponentProps<typeof PageHero>, 'hero'> & {
  route: string;
  /** Whether the breadcrumbs are given to search engines too. */
  schema?: boolean;
}) {
  const top = await siteTop(route, trail);
  return (
    <>
      {top.trail.length && schema ? <JsonLd data={breadcrumbSchema(top.trail, top.path)} /> : null}
      <PageHero {...hero} trail={top.trail} hero={top.hero} />
    </>
  );
}

/** Parts that share one background, such as the white band under a hero. */
export type Band = { parts: string[]; className: string; inside?: string };

/** Everything of a page of the website, from the hero down. */
export async function PageParts({
  route,
  hero = null,
  parts,
  bands = [],
  faq,
  extras = true,
}: {
  route: string;
  hero?: ReactNode;
  /** By the keys in lib/site-parts.ts; one that is null is not on the page now. */
  parts: Record<string, ReactNode>;
  bands?: Band[];
  /** The questions one of the parts shows, for the FAQPage data. */
  faq?: { part: string; items: FaqItem[]; schema?: boolean };
  /** False on a view of the page, such as page 2 of a list, that repeats none of its texts. */
  extras?: boolean;
}) {
  const settings = await siteSettings(route);
  const { preview } = renderScope();
  const marked = Boolean(preview?.route === route && preview.marked);
  const keys = siteParts(route)
    .slice(hasTop(route) ? 1 : 0)
    .map((p) => p.key);
  const items = arrange(keys, settings?.layout ?? null).filter(
    (i) => !i.hidden && (i.content ? extras : parts[i.key]),
  );
  const added = await addedParts(
    route,
    items.filter((i) => i.content),
    marked,
  );

  const mark = (key: string, node: ReactNode) =>
    marked ? (
      <div key={key} data-part={key}>
        {node}
      </div>
    ) : (
      node
    );

  // Parts beside each other that share a band are drawn in one.
  const drawn: ReactNode[] = [];
  for (let i = 0; i < items.length;) {
    const { key, content } = items[i];
    const band = bands.find((b) => b.parts.includes(key));
    if (content || !band) {
      drawn.push(<Part key={key} mark={mark(key, content ? added.get(key) : parts[key])} />);
      i++;
      continue;
    }
    const group: ReactNode[] = [];
    const from = key;
    while (i < items.length && !items[i].content && band.parts.includes(items[i].key)) {
      const k = items[i++].key;
      group.push(
        <div key={k} {...(marked ? { 'data-part': k } : {})}>
          {parts[k]}
        </div>,
      );
    }
    drawn.push(
      band.inside ? (
        <div key={from} className={band.className}>
          <div className={band.inside}>{group}</div>
        </div>
      ) : (
        <div key={from} className={band.className}>
          {group}
        </div>
      ),
    );
  }

  const answer = extras ? settings?.short_answer : undefined;
  const questions = pageFaqs({
    answer,
    faq: faq && items.some((i) => i.key === faq.part) ? faq : undefined,
    added: items,
    on: settings ? settings.faq_schema : faq?.schema !== false,
  });
  const colours = settings?.design?.colours ?? null;

  const page = (
    <>
      {questions.length ? <JsonLd data={faqSchema(questions)} /> : null}
      {hero ? <Top colours={colours}>{mark('hero', hero)}</Top> : null}
      {answer?.question || answer?.answer ? (
        <div className="container-page pt-12 [&>section]:mb-0">
          <ShortAnswerBox answer={answer} part={marked ? 'answer' : undefined} />
        </div>
      ) : null}
      {drawn}
    </>
  );
  const coloured = colours ? <div style={buttonVars(colours)}>{page}</div> : page;
  const fonts = settings?.design?.fonts;
  return fonts ? <PageFontsBox fonts={fonts}>{coloured}</PageFontsBox> : coloured;
}

/** Keeps a part's place in the list without a box around it. */
const Part = ({ mark }: { mark: ReactNode }) => mark;

function buttonVars({ button }: PageColours): CSSProperties {
  return {
    '--color-primary-container': button,
    '--color-on-primary': textOn(button),
    '--color-primary': `color-mix(in oklab, ${button} 82%, black)`,
  } as CSSProperties;
}

/** The top in its own colour. The other dark bands of the page keep the website's. */
function Top({ colours, children }: { colours: PageColours | null; children: ReactNode }) {
  if (!colours) return children;
  const light = textOn(colours.top) !== '#ffffff';
  return (
    <div
      style={
        {
          '--color-hero-navy': colours.top,
          // White is what the hero writes in; on a light colour it writes in navy.
          ...(light ? { '--color-white': textOn(colours.top) } : {}),
        } as CSSProperties
      }
    >
      {children}
    </div>
  );
}

/** The parts made in the admin, ready to draw. */
async function addedParts(route: string, items: LayoutItem[], marked: boolean) {
  const out = new Map<string, ReactNode>();
  if (!items.length) return out;
  const [pages, links] = await Promise.all([getLivePages(), linksLeft(route)]);
  const doc = applyLinks(
    { type: 'doc', content: items.map((i) => ({ type: 'part', content: i.content!.content })) },
    links,
  );
  const extras = await pageExtras(
    { type: 'doc', content: items.flatMap((i) => i.content!.content) },
    cardsInside({ route }, pages),
    marked,
  );
  items.forEach((item, i) =>
    out.set(
      item.key,
      <div className="container-page py-12 [--container-page:1120px] lg:py-16">
        <PostBody doc={{ type: 'doc', content: doc.content[i].content ?? [] }} extras={extras} />
      </div>,
    ),
  );
  return out;
}

/** Every question a visitor can read on the page and search engines are told of. */
function pageFaqs({
  answer,
  faq,
  added,
  on,
}: {
  answer?: { question: string; answer: string };
  faq?: { items: FaqItem[] };
  added: LayoutItem[];
  on: boolean;
}): FaqItem[] {
  if (!on) return [];
  return [
    ...(answer ? [answer] : []),
    ...(faq?.items ?? []),
    ...added.flatMap((i) =>
      i.content
        ? [...walk(shownContent(i.content))].filter((b) => b.type === 'faq').flatMap(fullFaq)
        : [],
    ),
  ].filter((q) => q.question.trim() && q.answer.trim());
}

const faqSchema = (questions: FaqItem[]) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: questions.map((q) => ({
    '@type': 'Question',
    name: q.question,
    acceptedAnswer: { '@type': 'Answer', text: stripMarkdown(q.answer) },
  })),
});
