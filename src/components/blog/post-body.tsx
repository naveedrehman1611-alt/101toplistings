import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { common, createLowlight } from 'lowlight';
import {
  fullFaq,
  headingOf,
  inlineText,
  tableOfContents,
  type Block,
  type CardItem,
  type Doc,
  type ImageAttrs,
  type Layout,
  type PriceItem,
} from '@/lib/blog-content';
import { NewsletterForm } from '@/components/newsletter-form';
import { AuthorBox, type PostAuthor } from './author-box';
import {
  BusinessesBlock,
  ButtonBlock,
  CardsBlock,
  CtaBlock,
  EmbedBlock,
  FaqBlock,
  ImageBlock,
  ListingBlock,
  PageCards,
  PricingBlock,
  type ArticleListing,
  type PageCard,
} from './blocks';
import './article.css';

/** What an article needs besides its own blocks. */
export type BodyExtras = {
  author: PostAuthor | null;
  /** Set inside the editor, where nothing may be sent. */
  preview?: boolean;
  /** By listing id. A listing that has left the site is not here, and its card is left out. */
  listings: Record<string, ArticleListing>;
  /** By businessKey(): the businesses each “businesses” block shows. */
  businesses?: Record<string, ArticleListing[]>;
  /** By service: the prices kept in Admin → Content → Service prices. */
  prices?: Record<string, PriceItem[]>;
  /** The pages inside this one. */
  pages?: PageCard[];
  labels: {
    written_by: string;
    view_profile: string;
    newsletter_heading: string;
    newsletter_text: string;
  };
};

/** Two blocks that ask for the same businesses share one answer. */
export const businessKey = (a: Record<string, unknown> = {}) =>
  [a.category, a.city, a.count].map((v) => String(v ?? '')).join('|');

/**
 * An article as React elements. The blocks come from parseContent, and no HTML
 * string is ever made from them, so text typed as markup is shown as text.
 */
export function PostBody({
  doc,
  extras,
  marked = false,
}: {
  doc: Doc;
  extras: BodyExtras;
  /** In the admin's preview: each block says which it is, so a click can open it. */
  marked?: boolean;
}) {
  const ids = tableOfContents(doc);
  // Pairs each top-level heading with its entry in the table of contents.
  let heading = 0;
  return (
    <div className="article-body">
      {doc.content.map((b, i) => {
        if (b.attrs?.hidden === true) return null;
        const shown = block(b, extras, headingOf(b) ? ids[heading++]?.id : undefined);
        return marked ? (
          <div key={i} data-part={i}>
            {shown}
          </div>
        ) : (
          <Fragment key={i}>{shown}</Fragment>
        );
      })}
    </div>
  );
}

const children = (b: Block, x: BodyExtras) =>
  (b.content ?? []).map((c, i) => <Fragment key={i}>{block(c, x)}</Fragment>);

const alignOf = (b: Block): CSSProperties | undefined =>
  b.attrs?.textAlign ? { textAlign: b.attrs.textAlign as CSSProperties['textAlign'] } : undefined;

function block(b: Block, x: BodyExtras, id?: string): ReactNode {
  const a = b.attrs ?? {};
  switch (b.type) {
    case 'paragraph':
      return <p style={alignOf(b)}>{inline(b)}</p>;
    case 'heading': {
      const Tag = `h${a.level}` as 'h2' | 'h3' | 'h4';
      return (
        <Tag id={id} style={alignOf(b)}>
          {inline(b)}
        </Tag>
      );
    }
    case 'bulletList':
      return <ul>{children(b, x)}</ul>;
    case 'orderedList':
      return <ol start={a.start as number | undefined}>{children(b, x)}</ol>;
    case 'listItem':
      return <li>{children(b, x)}</li>;
    case 'blockquote':
      return <blockquote>{children(b, x)}</blockquote>;
    case 'callout':
      return (
        <div className="callout" data-tone={String(a.tone)}>
          {children(b, x)}
        </div>
      );
    case 'horizontalRule':
      return <hr />;
    case 'codeBlock':
      return (
        // Focusable so a long line can be scrolled from the keyboard.
        <pre tabIndex={0}>
          <code>{highlight(inlineText(b), a.language as string | null)}</code>
        </pre>
      );
    case 'table':
      return (
        <div className="tableWrapper" tabIndex={0} role="region" aria-label="Table">
          <table>
            <tbody>{children(b, x)}</tbody>
          </table>
        </div>
      );
    case 'tableRow':
      return <tr>{children(b, x)}</tr>;
    case 'tableHeader':
    case 'tableCell': {
      const Cell = b.type === 'tableHeader' ? 'th' : 'td';
      return (
        <Cell
          colSpan={(a.colspan as number) > 1 ? (a.colspan as number) : undefined}
          rowSpan={(a.rowspan as number) > 1 ? (a.rowspan as number) : undefined}
        >
          {children(b, x)}
        </Cell>
      );
    }
    case 'image':
      if (a.path) return <ImageBlock attrs={a as unknown as ImageAttrs} />;
      return x.preview ? (
        <div className="mt-6 grid min-h-32 place-items-center rounded-xl border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-center text-sm text-[#475569]">
          Picture still to choose: {String(a.alt)}
        </div>
      ) : null;
    case 'embed':
      return <EmbedBlock url={String(a.url)} caption={a.caption as string} />;
    case 'button':
      return <ButtonBlock label={String(a.label)} href={String(a.href)} />;
    case 'cta':
      return (
        <CtaBlock
          heading={String(a.heading)}
          text={a.text as string}
          label={a.label as string}
          href={a.href as string}
        />
      );
    case 'faq': {
      const items = fullFaq(b);
      return items.length ? <FaqBlock items={items} heading={a.heading as string} id={id} /> : null;
    }
    case 'cards':
      return <CardsBlock items={a.items as CardItem[]} layout={a.layout as Layout} />;
    case 'pricing': {
      const items = a.service ? x.prices?.[String(a.service)] : (a.items as PriceItem[]);
      return items?.length ? <PricingBlock items={items} layout={a.layout as Layout} /> : null;
    }
    case 'businesses':
      return (
        <BusinessesBlock
          listings={x.businesses?.[businessKey(a)] ?? []}
          layout={a.layout as Layout}
          label={x.labels.view_profile}
        />
      );
    case 'childPages':
      return x.pages?.length ? (
        <PageCards
          pages={x.pages}
          layout={a.layout as Layout}
          heading={a.heading as string}
          id={id}
        />
      ) : null;
    case 'listing': {
      const listing = x.listings[String(a.id)];
      return listing ? <ListingBlock listing={listing} label={x.labels.view_profile} /> : null;
    }
    case 'authorBio':
      return x.author ? <AuthorBox author={x.author} label={x.labels.written_by} /> : null;
    case 'newsletter':
      return (
        <aside className="bg-hero-navy mt-8 rounded-2xl p-6 text-white">
          <p className="font-display m-0 text-lg font-bold text-white">
            {x.labels.newsletter_heading}
          </p>
          <p className="m-0 mt-1 mb-3 text-white/80">{x.labels.newsletter_text}</p>
          {x.preview ? (
            // The editor is a form itself, and a form cannot hold another.
            <div className="flex gap-2 text-sm">
              <span className="flex-1 rounded-lg border border-white/25 px-3 py-2.5 text-white/60">
                Enter your email
              </span>
              <span className="bg-primary-container rounded-lg px-4 py-2.5 font-semibold">
                Subscribe
              </span>
            </div>
          ) : (
            <NewsletterForm />
          )}
        </aside>
      );
    default:
      return null;
  }
}

function inline(b: Block): ReactNode {
  return b.content?.map((n, i) => {
    if (n.type === 'hardBreak') return <br key={i} />;
    let out: ReactNode = n.text;
    for (const m of n.marks ?? []) {
      if (m.type === 'bold') out = <strong>{out}</strong>;
      else if (m.type === 'italic') out = <em>{out}</em>;
      else if (m.type === 'underline') out = <u>{out}</u>;
      else if (m.type === 'strike') out = <s>{out}</s>;
      else if (m.type === 'code') out = <code>{out}</code>;
      else if (m.type === 'textStyle') {
        out = <span style={{ color: String(m.attrs?.color) }}>{out}</span>;
      } else if (m.type === 'link') {
        const href = String(m.attrs?.href);
        out = <a href={href}>{out}</a>;
      }
    }
    return <Fragment key={i}>{out}</Fragment>;
  });
}

const lowlight = createLowlight(common);

type Hast = {
  type: string;
  value?: string;
  properties?: { className?: string[] };
  children?: Hast[];
};

/** Coloured code as elements; plain when no known language was chosen. */
function highlight(code: string, language: string | null): ReactNode {
  if (!language || !lowlight.registered(language)) return code;
  const paint = (nodes: Hast[] = []): ReactNode =>
    nodes.map((n, i) =>
      n.type === 'text' ? (
        n.value
      ) : (
        <span key={i} className={n.properties?.className?.join(' ')}>
          {paint(n.children)}
        </span>
      ),
    );
  return paint((lowlight.highlight(language, code) as unknown as Hast).children);
}
