'use client';

import {
  firstText,
  hasRatingSchema,
  pageQuestions,
  readSchema,
  type SchemaType,
} from '@/lib/custom-page';
import { mediaUrl } from '@/lib/media';
import { MAX_DESCRIPTION, MAX_TITLE, metaDescription, wholeTitle } from '@/lib/meta-text';
import { customPageSchema } from '@/lib/page-schema';
import { pageTrail } from '@/lib/page-tree';
import { ImageField } from '../blog-editor/image-field';
import { FormField, Section, SwitchField, inputCls, selectCls, textareaCls } from '../kit';
import { CheckList, type Desk } from './desk';
import { Choice, Warn, toEditorImage, toPageImage } from './shared';
import { fieldId, type TabProps } from './types';

const TYPES: [SchemaType, string][] = [
  ['WebPage', 'Web page'],
  ['CollectionPage', 'Collection, for a main page with pages inside'],
  ['Service', 'Service'],
  ['Article', 'Article'],
];

const attr = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function Count({ n, max }: { n: number; max: number }) {
  return (
    <span className={n > max ? 'font-semibold text-[#B45309]' : 'text-[#64748B]'}>
      {n} of {max}
    </span>
  );
}

/** What the checks found, and the one thing they cannot see. */
export function SeoCheck({
  desk,
  firstHand,
  onFirstHand,
}: {
  desk: Desk;
  firstHand: boolean;
  onFirstHand: (on: boolean) => void;
}) {
  const { bad, warn, off } = desk.verdict;
  return (
    <Section
      title="On-page SEO check"
      description={
        off && !bad
          ? 'This page is not in Google, so there is little to check.'
          : bad || warn
            ? `${bad ? `${bad} to fix` : 'No mistakes'}, ${warn} to improve. It follows what you write, and it never stops a save.`
            : 'Everything is fine.'
      }
      bodyClassName="flex flex-col gap-3 px-5 pt-2 pb-5"
    >
      <CheckList checks={desk.checks} fix={desk.fix} />
      <div id={fieldId('first_hand')} className="border-t border-[#EEF2F7] pt-2">
        <SwitchField
          label="This page has something of our own: experience, our own picture or a real example"
          help="Google values that most, and no program can check it. Tick it once you have seen to it."
          checked={firstHand}
          onChange={onFirstHand}
        />
      </div>
    </Section>
  );
}

/** What search engines and shared links show of this one page. */
export function SeoTab({
  id,
  page,
  change,
  options,
  tree,
  path,
  track,
  desk,
  dates,
}: TabProps & { dates: { updated: string; published: string | null } }) {
  const title = wholeTitle(page.seo_title || page.title || 'Page title', options.brand);
  const description = page.seo_description || metaDescription(firstText(page), page.title);
  const url = `${options.siteUrl}${path}`;
  const heroShown = page.hero.place !== 'none' ? page.hero.image : null;
  const share = page.og_image ?? heroShown;
  const own = readSchema(page.schema_custom);
  const trail = pageTrail(page, tree, (route) => options.site.find((s) => s.route === route));
  const schema = customPageSchema(
    {
      id,
      path,
      data: { ...page, title: page.title || 'Page title' },
      updated_at: dates.updated,
      published_at: dates.published,
    },
    trail,
    tree.filter((p) => !p.draft),
  );
  const tags = [
    `<title>${attr(title)}</title>`,
    `<meta name="description" content="${attr(description)}">`,
    `<meta name="robots" content="${page.noindex ? 'noindex, follow' : 'index, follow'}">`,
    `<link rel="canonical" href="${url}">`,
    `<meta property="og:title" content="${attr(title)}">`,
    `<meta property="og:description" content="${attr(description)}">`,
    `<meta property="og:url" content="${url}">`,
    ...(share ? [`<meta property="og:image" content="${mediaUrl(share.path)}">`] : []),
  ];

  return (
    <>
      <SeoCheck
        desk={desk}
        firstHand={page.first_hand}
        onFirstHand={(first_hand) => change({ first_hand })}
      />
      <Section
        title="Google"
        description={`Only this page: ${page.title || 'New page'}, ${path}`}
        bodyClassName="flex flex-col gap-4 px-5 pt-[18px] pb-5"
      >
        <Choice
          name="index"
          label="Show this page in Google?"
          value={page.noindex ? 'no' : 'yes'}
          options={[
            { value: 'yes', title: 'Index', text: 'Google may show it. It is in the sitemap.' },
            {
              value: 'no',
              title: 'Noindex',
              text: 'Kept out of Google and the sitemap. Visitors can still open it.',
            },
          ]}
          onChange={(v) => change({ noindex: v === 'no' })}
        />
        <FormField
          label="Meta title"
          htmlFor={fieldId('seo_title')}
          counter={<Count n={title.length} max={MAX_TITLE} />}
          help={`Left empty, the page title is used. “| ${options.brand}” is added where it fits.`}
        >
          <input
            id={fieldId('seo_title')}
            value={page.seo_title}
            maxLength={200}
            placeholder={page.title}
            onChange={(e) => change({ seo_title: e.target.value })}
            className={inputCls}
          />
        </FormField>
        <FormField
          label="Meta description"
          htmlFor={fieldId('seo_description')}
          counter={<Count n={description.length} max={MAX_DESCRIPTION} />}
          help="Left empty, it is taken from the start of the page."
        >
          <textarea
            id={fieldId('seo_description')}
            rows={3}
            value={page.seo_description}
            maxLength={400}
            placeholder={description}
            onChange={(e) => change({ seo_description: e.target.value })}
            className={textareaCls}
          />
        </FormField>
        <div className="rounded-lg border border-[#E2E8F0] p-4">
          <p className="m-0 mb-2 text-[12px] font-semibold text-[#64748B]">
            About how Google shows it
          </p>
          <div className="truncate text-[12.5px] text-[#4D5156]">
            {[options.siteUrl.replace(/^https?:\/\//, ''), ...path.split('/').filter(Boolean)].join(
              ' › ',
            )}
          </div>
          <div className="mt-0.5 text-[18px] leading-snug text-[#1A0DAB]">{title}</div>
          <div className="mt-1 text-[13px] leading-snug text-[#4D5156]">{description}</div>
          {page.noindex ? <Warn>This page is kept out of Google.</Warn> : null}
        </div>
      </Section>

      <Section
        title="Share picture"
        description="Shown when the page is shared on Facebook, WhatsApp or LinkedIn. 1200 × 630 is best."
        bodyClassName="flex flex-col gap-2 px-5 pt-[18px] pb-5"
      >
        <ImageField
          key={page.og_image?.id ?? 'none'}
          name="og"
          initial={toEditorImage(page.og_image)}
          title="Share picture"
          empty={
            heroShown
              ? 'The hero image is used. Choose another one'
              : 'The website’s own picture is used. Choose another one'
          }
          shape={1.91}
          track={track}
          onChange={(i) => change({ og_image: toPageImage(i) })}
        />
      </Section>

      <Section
        title="Schema"
        description="Tells search engines what the page is, in their own format."
        bodyClassName="flex flex-col gap-4 px-5 pt-[18px] pb-5"
      >
        <FormField label="Schema type" htmlFor={fieldId('schema_type')}>
          <select
            id={fieldId('schema_type')}
            value={page.schema_type}
            onChange={(e) => change({ schema_type: e.target.value as SchemaType })}
            className={selectCls}
          >
            {TYPES.map(([v, name]) => (
              <option key={v} value={v}>
                {name}
              </option>
            ))}
          </select>
        </FormField>
        <SwitchField
          label="Add FAQ schema (FAQPage)"
          help={`${pageQuestions(page).length} question(s) on this page. Since 7 May 2026 Google shows no FAQ list in search results, so the schema does no harm and is not needed either. The questions themselves still help visitors.`}
          checked={page.faq_schema}
          onChange={(faq_schema) => change({ faq_schema })}
        />
        <FormField
          label="My own schema (JSON-LD), optional"
          htmlFor={fieldId('schema_custom')}
          help="Paste JSON-LD from ChatGPT, Claude or a schema tool."
        >
          <textarea
            id={fieldId('schema_custom')}
            rows={6}
            value={page.schema_custom}
            maxLength={50000}
            spellCheck={false}
            placeholder='{ "@context": "https://schema.org", "@type": "Service", … }'
            onChange={(e) => change({ schema_custom: e.target.value })}
            className={`${textareaCls} font-mono text-[12.5px]`}
          />
          {'error' in own ? (
            <Warn>{own.error} It is kept here and left off the page.</Warn>
          ) : hasRatingSchema(page.schema_custom) ? (
            <Warn>
              There is a review or a rating in it. Google allows that only for real reviews that
              visitors can read on this page.
            </Warn>
          ) : null}
        </FormField>
      </Section>

      <Section title="Code of this page" bodyClassName="flex flex-col gap-3 px-5 pt-[18px] pb-5">
        <Code title="Meta tags" text={tags.join('\n')} />
        <Code title="Schema" text={schema.map((s) => JSON.stringify(s, null, 2)).join('\n\n')} />
      </Section>
    </>
  );
}

function Code({ title, text }: { title: string; text: string }) {
  return (
    <details>
      <summary className="cursor-pointer text-[13px] font-semibold text-[#062347]">{title}</summary>
      <pre className="m-0 mt-2 max-h-80 overflow-auto rounded-lg bg-[#F8FAFC] p-3 text-[12px] leading-relaxed whitespace-pre-wrap text-[#334155]">
        {text}
      </pre>
    </details>
  );
}
