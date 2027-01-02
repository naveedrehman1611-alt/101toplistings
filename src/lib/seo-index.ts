import 'server-only';
import { ownMetadata } from '@/components/site-routes';
import { check } from './action-flow';
import { markdownToBlocks, parseContent } from './blog-content';
import { getPageContent } from './content/get';
import { EMPTY_PAGE, FOOTER_PLACES, type PageData, type PageLink } from './custom-page';
import { PAGE_COLUMNS, pageFromRow, type PageRow } from './custom-pages';
import { core, sameText } from './keywords';
import { wholeTitle, type OwnMeta } from './meta-text';
import { moved } from './moves';
import { siteNav } from './nav-tree';
import type { Db } from './page-action';
import { allPages, menuRows } from './page-editor-data';
import { aboveMine, aboveSite, leadsToPage } from './page-links';
import {
  checkPage,
  countKeyword,
  linksOut,
  verdict,
  type IndexPage,
  type OkPair,
  type SeoIndex,
  type Verdict,
} from './page-seo';
import { aboutPage, aboutSite, wordsOfPage, wordsOfSite, type PageWords } from './page-words';
import { getSettings, settingText } from './queries';
import { RULES_KEY, parseRules, type SeoRules } from './seo-rules';
import { readTables, siteData, siteSpec } from './site-edit-data';
import { navFrame } from './site-nav';
import { SITE_PAGES, editSitePage } from './site-pages';
import { getMoves } from './site-settings';

/**
 * Every page of the website read once, for the checks that compare pages: the
 * same keyword, the same title, the same question, links from one to another.
 * The editors get the index and check their own page as it is typed; the list of
 * pages gets a verdict on each.
 */

export type SeoBase = { index: SeoIndex; rules: SeoRules };
export type ReadPage = { page: IndexPage; words: PageWords };

/** What checks a page on its own, without the others. */
export async function readRules(db: Db): Promise<SeoRules> {
  const row = check(
    await db.from('settings').select('value').eq('key', RULES_KEY).maybeSingle(),
  ) as { value: unknown } | null;
  return parseRules(row?.value);
}

/** What other pages may call it when they link to it. */
const callIt = (w: PageWords) => [
  ...new Set(
    [w.name, core(w.keyword), ...w.others.map(core)]
      .map((t) => t.trim().replace(/\s+/g, ' '))
      .filter((t) => t.length > 2)
      .map((t) => t.toLowerCase()),
  ),
];

/**
 * `titles` are the slow part, and can only be read while a page is drawn: a
 * server action leaves them out.
 */
async function readAll(db: Db, rules: SeoRules, titles = true): Promise<ReadPage[]> {
  const tables = await readTables(db);
  const now = (route: string) => tables.settings.get(route);

  // One after the other, and before anything else: each draws on the page as the code has it.
  const own = new Map<string, OwnMeta>();
  const site = SITE_PAGES.flatMap((p) => {
    const spec = now(p.route)?.deleted_at ? null : siteSpec(p.route);
    return spec
      ? [{ spec, path: now(p.route)?.path ?? p.route, state: tables.stateOf(p.route) }]
      : [];
  });
  for (const { spec, state } of site) {
    if (titles && spec.hasSeo && (!state.seo?.title || !state.seo.description)) {
      own.set(spec.route, await ownMetadata(spec.route));
    }
  }

  const [settings, moves, mine, posts] = await Promise.all([
    getSettings(),
    getMoves(),
    db.from('custom_pages').select(PAGE_COLUMNS).order('created_at').limit(1000),
    db
      .from('blog_posts')
      .select(
        'id, slug, title, standfirst, body, content, seo_title, seo_description, focus_keyword',
      )
      .eq('is_published', true)
      .limit(1000),
  ]);
  const brand = settingText(settings, 'brand.name', 'RankYouSite') || 'RankYouSite';
  const rows = check(mine) as unknown as PageRow[];
  const paths = new Map(rows.map((r) => [r.id, r.status === 'published' ? r.path : '']));
  const hrefOf = (l: PageLink) => (l.page_id ? (paths.get(l.page_id) ?? '') : moved(l.href, moves));

  const entry = (
    words: PageWords,
    more: Pick<IndexPage, 'kind' | 'edit' | 'counted' | 'above'>,
  ): ReadPage => {
    const count = countKeyword(words, rules);
    return {
      words,
      page: {
        id: words.id,
        name: words.name,
        path: words.path,
        title: words.title,
        description: words.description,
        keyword: words.keyword,
        times: words.keyword ? count.total : null,
        words: count.words,
        questions: [...new Set(words.questions.map((q) => sameText(q.question)).filter(Boolean))],
        from: [],
        words_for_links: callIt(words),
        ...more,
      },
    };
  };

  const read: ReadPage[] = [
    ...rows.map((row) => {
      const p = pageFromRow(row);
      return entry(wordsOfPage(p, aboutPage(p, { id: row.id, path: row.path, brand, hrefOf })), {
        kind: 'mine',
        edit: `/admin/pages/${row.id}`,
        counted: row.status === 'published' && !p.noindex && !p.redirect_to,
        above: aboveMine(
          p,
          rows as unknown as {
            id: string;
            parent_id: string | null;
            parent_path: string | null;
          }[],
        ),
      });
    }),
    ...site.map(({ spec, path, state }) => {
      const data = siteData(spec, state, path);
      const meta = own.get(spec.route) ?? { title: '', description: '' };
      return entry(wordsOfSite(spec, data, aboutSite(spec, data, meta, { path, brand, hrefOf })), {
        kind: 'site',
        edit: editSitePage(spec.route),
        counted: spec.hasSeo && !data.seo.noindex,
        above: aboveSite(spec.parent),
      });
    }),
    ...(
      check(posts) as {
        id: string;
        slug: string;
        title: string;
        standfirst: string | null;
        body: string | null;
        content: unknown;
        seo_title: string | null;
        seo_description: string | null;
        focus_keyword: string | null;
      }[]
    ).map((post) =>
      entry(
        wordsOfPage(
          {
            ...EMPTY_PAGE,
            title: post.title,
            content: post.content ? parseContent(post.content) : markdownToBlocks(post.body ?? ''),
            focus_keyword: post.focus_keyword ?? '',
          },
          {
            id: post.id,
            name: post.title,
            path: `/blog/${post.slug}`,
            title: wholeTitle(post.seo_title ?? post.title, brand),
            description: post.seo_description ?? post.standfirst ?? '',
            brand,
            hrefOf,
          },
        ),
        {
          kind: 'post',
          edit: `/admin/blog/${post.id}`,
          counted: true,
          above: aboveSite('/blog'),
        },
      ),
    ),
  ];

  // Who links to whom, by the addresses that lead somewhere now.
  const at = new Map(read.map((r) => [r.page.path, r.page]));
  for (const { page, words } of read) {
    for (const href of linksOut(words)) {
      const to = at.get(href) ?? at.get(moved(href, moves));
      if (to && to !== page && !to.from.includes(page.id)) to.from.push(page.id);
    }
  }
  return read;
}

async function readOk(db: Db): Promise<OkPair[]> {
  const rows = check(await db.from('keyword_ok').select('page_a, page_b, keyword')) as {
    page_a: string;
    page_b: string;
    keyword: string;
  }[];
  return rows.map((r) => ({ a: r.page_a, b: r.page_b, keyword: r.keyword }));
}

/** The words of every page, for the search of places to link from. */
export async function readPages(db: Db): Promise<ReadPage[]> {
  return readAll(db, await readRules(db), false);
}

/** For an editor: call it before the rest of the page is read. */
export async function readSeo(db: Db): Promise<SeoBase> {
  const rules = await readRules(db);
  const [pages, ok] = [await readAll(db, rules), await readOk(db)];
  return { rules, index: { pages: pages.map((p) => p.page), ok } };
}

/** For the list of pages: every page's verdict too. */
export async function readVerdicts(db: Db): Promise<SeoBase & { verdicts: Map<string, Verdict> }> {
  const rules = await readRules(db);
  const read = await readAll(db, rules);
  const [ok, tree, { header }, words, moves] = await Promise.all([
    readOk(db),
    allPages(db),
    menuRows(db),
    getPageContent('site'),
    getMoves(),
  ]);
  const index: SeoIndex = { pages: read.map((p) => p.page), ok };
  const nav = siteNav(header, tree, navFrame(words, moves), true);
  const footer = FOOTER_PLACES.map((id) => ({ id, heading: words[id].heading || 'Extra column' }));
  return {
    rules,
    index,
    verdicts: new Map(
      read
        .filter((r) => r.page.kind !== 'post')
        .map(({ page, words: w }) => {
          const mine = tree.find((p) => p.id === page.id);
          const into = mine
            ? leadsToPage(
                page.id,
                page.path,
                {
                  parent_id: mine.parent_id ?? '',
                  parent_path: mine.parent_path ?? '',
                  show_on_parent: mine.show_on_parent,
                  footer_place: (mine.footer_place ?? '') as PageData['footer_place'],
                },
                { nav, tree, linked: tree, site: SITE_PAGES, footer, index },
              ).filter((l) => l.live).length
            : null;
          return [page.id, verdict(checkPage(w, rules, index, { above: page.above, into }))];
        }),
    ),
  };
}
